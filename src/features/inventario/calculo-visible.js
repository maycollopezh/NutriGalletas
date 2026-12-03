// Presentación del mismo modelo de inventario utilizado por las recomendaciones.
// No escribe en la base ni modifica el inventario: la vista previa usa una copia.
import { today } from '../../domain/domain.js';
import {
  aggregateDailySales,
  demandStatistics,
  shiftInventoryDay,
} from '../../investigacion-operativa/demanda.js';
import { inventoryPlan } from '../../investigacion-operativa/plan-inventario.js';
import { Z } from '../../investigacion-operativa/parametros.js';
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const n = (v, digits = 4) =>
  v == null || !Number.isFinite(v)
    ? 'Sin estimación'
    : new Intl.NumberFormat('es-BO', { maximumFractionDigits: digits }).format(v);
const source = (p) =>
  p.demanda_fuente === 'historico' ? 'Histórico de ventas' : 'Valores manuales';
export function historyFor(data, productId, days = 30) {
  const day = today();
  return {
    ...demandStatistics(
      data.demanda_inventario || aggregateDailySales(data, day),
      productId,
      days,
      day,
    ),
    days,
    from: shiftInventoryDay(day, -days),
    to: shiftInventoryDay(day, -1),
  };
}
export function averagesView(data, products) {
  return /* HTML */ `<section class="panel iop-averages">
    <h2>Promedios por producto</h2>
    <p>
      Promedio diario = paquetes vendidos ÷ días del período. Se incluyen días sin ventas
      y se excluye hoy. La demanda anual proyectada es el promedio × 365; no son ventas
      anuales observadas.
    </p>
    <div class="iop-table-scroll">
      <table>
        <thead>
          <tr>
            <th>Producto / período</th>
            <th>Paquetes vendidos</th>
            <th>Cálculo del promedio diario</th>
            <th>Proyección anual</th>
            <th>Fuente vigente</th>
          </tr>
        </thead>
        <tbody>
          ${products
            .map((product) => {
              const p = data.parametros_inventario?.find(
                  (x) => x.producto_id === product.id,
                ),
                h = historyFor(data, product.id, p?.periodo_dias || 30);
              return `<tr><td><b>${esc(product.nombre)}</b><br><small>${h.from} → ${h.to}</small></td><td>${n(h.units, 0)}</td><td>${n(h.units, 0)} ÷ ${h.days} = <b>${n(h.mean)} paquetes/día</b></td><td>${n(h.mean * 365, 2)} paquetes/año</td><td>${p ? source(p) : 'Sin configurar'}</td></tr>`;
            })
            .join('')}
        </tbody>
      </table>
    </div>
    <p class="field-hint">
      Cada producto usa su período configurado (30 días si aún no tiene configuración). Un
      historial incompleto puede subestimar la demanda; el modelo considera cero los días
      sin registros.
    </p>
  </section>`;
}
export function calculationView(data, product, p, { preview = false } = {}) {
  const r = inventoryPlan(data, product, p),
    h = historyFor(data, product.id, p.periodo_dias);
  const step = (title, formula, substitution) =>
    `<div class="iop-step"><h4>${title}</h4><code>${formula}</code><p>${substitution}</p></div>`;
  const daily =
    p.demanda_fuente === 'historico'
      ? `${n(h.units, 0)} paquetes ÷ ${h.days} días = <b>${n(r.daily, 6)} paquetes/día</b>`
      : `${n(p.demanda_anual, 2)} paquetes/año ÷ 365 = <b>${n(r.daily, 6)} paquetes/día</b>`;
  return /* HTML */ `<section class="iop-calculation">
    <div class="iop-calculation-head">
      <span class="badge ${preview ? 'warn' : 'neutral'}"
        >${preview ? 'Vista previa · sin guardar' : 'Configuración vigente'}</span
      >
      <h3>${source(p)}</h3>
    </div>
    <div class="iop-results">
      <div>
        <small>Demanda diaria (d)</small
        ><strong>${n(r.daily)}<small> paquetes/día</small></strong>
      </div>
      <div>
        <small>Stock mínimo / punto de pedido (R)</small
        ><strong>${n(r.reorder, 0)}<small> paquetes</small></strong>
      </div>
      <div>
        <small>Pedido económico (Q*)</small
        ><strong>${n(r.eoq, 0)}<small> paquetes</small></strong>
      </div>
      <div>
        <small>Compra sugerida ahora</small
        ><strong>${n(r.suggested, 0)}<small> paquetes</small></strong>
      </div>
    </div>
    <div class="iop-steps">
      ${step(
        '1. Demanda diaria',
        p.demanda_fuente === 'historico' ? 'd = Σ ventas / N' : 'd = D / 365',
        daily,
      )}
      ${step(
        '2. Demanda anual proyectada',
        'D = d × 365',
        `${n(r.daily, 6)} × 365 = <b>${n(r.annual, 2)} paquetes/año</b>`,
      )}
      ${r.daily > 0
        ? `${step('3. Reserva de seguridad (SS)', p.seguridad_metodo === 'manual' ? 'SS = reserva ingresada' : 'SS = techo(z × s × √L)', p.seguridad_metodo === 'manual' ? `<b>${n(r.safety, 0)} paquetes</b> ingresados manualmente.` : `techo(${n(Z[String(p.nivel_servicio)], 6)} × ${n(r.deviation, 6)} × √${p.plazo_entrega_dias}) = <b>${n(r.safety, 0)} paquetes</b>. s es la desviación muestral diaria.`)}
  ${step('4. Stock mínimo / punto de pedido', 'R = techo(d × L + SS)', `techo(${n(r.daily, 6)} × ${p.plazo_entrega_dias} + ${r.safety}) = <b>${r.reorder} paquetes</b>. Se redondea hacia arriba.`)}
  ${step('5. Cantidad económica de pedido', 'Q* = √(2 × D × S / H)', `√(2 × ${n(r.annual, 4)} × ${n(p.costo_pedido, 2)} / ${n(p.costo_mantenimiento_anual, 2)}) = ${n(r.exact, 4)} → <b>${r.eoq} paquetes</b>. Se elige el entero de menor costo entre piso y techo.`)}
  ${step('6. Cuándo y cuánto comprar', 'P = stock + tránsito; comprar si P ≤ R', `${r.stock} disponibles + ${p.unidades_en_camino} en camino = <b>${r.position} paquetes</b>. ${r.position} ${r.needsOrder ? '≤' : '>'} ${r.reorder}: <b>${esc(r.status)}</b>.<br>Cupo por capacidad: ${r.capacityRoom}; por vida útil: ${r.shelfRoom}. Cantidad factible = mín(${r.eoq}, ${r.capacityRoom}, ${r.shelfRoom}) = ${r.feasible}. Compra ahora: <b>${r.suggested} paquetes</b>.`)}
  ${step('7. Cobertura y costo anual relevante', 'Cobertura = stock / d; CT = (D/Q)S + (Q/2 + SS)H', `Cobertura: ${r.stock} ÷ ${n(r.daily, 6)} = <b>${n(r.coverage, 2)} días</b>.<br>CT en Q = ${r.eoq}: (${n(r.annual, 4)} / ${r.eoq}) × ${n(p.costo_pedido, 2)} + (${r.eoq} / 2 + ${r.safety}) × ${n(p.costo_mantenimiento_anual, 2)} = <b>Bs ${n(r.costAtEOQ, 2)}/año</b>. Excluye el costo de compra de mercancía.`)}`
        : '<p class="notice">No hay demanda positiva en este período: no se estiman stock mínimo, EOQ ni cobertura. Revisa otro período o utiliza el modo manual.</p>'}
    </div>
    <details class="iop-history">
      <summary>Ver datos del promedio y variabilidad (${h.days} días)</summary>
      <p>
        ${h.from} → ${h.to}. ${n(h.units, 0)} paquetes;
        ${h.series.filter((v) => v > 0).length} días con ventas y
        ${h.series.filter((v) => !v).length} sin registros de venta.
      </p>
      <p>
        <code>s = √[Σ(xᵢ − d̄)² / (N − 1)]</code><br />Desviación muestral:
        <b>${n(h.deviation, 6)} paquetes/día</b>. Se usa para la reserva estadística, solo
        en modo histórico.
      </p>
      <div class="iop-table-scroll iop-history-rows">
        <table>
          <thead>
            <tr>
              <th>Día completo</th>
              <th>Paquetes vendidos</th>
            </tr>
          </thead>
          <tbody>
            ${h.series
              .map(
                (v, i) =>
                  `<tr><td>${shiftInventoryDay(h.from, i)}</td><td>${n(v, 0)}</td></tr>`,
              )
              .join('')}
          </tbody>
          <tfoot>
            <tr>
              <th>Total / días</th>
              <td>${n(h.units, 0)} / ${h.days} = ${n(h.mean, 6)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </details>
    ${r.warnings.length
      ? `<details><summary>Supuestos y límites del modelo</summary><ul>${r.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></details>`
      : ''}
    <p class="field-hint">
      Los resultados usan la precisión completa; los valores mostrados están redondeados.
      L: plazo del proveedor; S: Bs por pedido; H: Bs por paquete y año. EOQ clásico con
      restricciones prácticas de capacidad y vida útil.
    </p>
  </section>`;
}
const numericKeys = [
  'demanda_anual',
  'periodo_dias',
  'costo_pedido',
  'costo_mantenimiento_anual',
  'plazo_entrega_dias',
  'stock_seguridad',
  'nivel_servicio',
  'vida_util_dias',
  'capacidad_maxima',
  'unidades_en_camino',
];
export function planningValues(form) {
  const values = Object.fromEntries(new FormData(form));
  for (const key of numericKeys) values[key] = Number(values[key]);
  values.supuestos = String(values.supuestos || '').trim();
  return values;
}
export function syncPlanningPreview(form, data) {
  if (!form) return;
  const manual = form.elements.demanda_fuente.value === 'manual';
  const daily = form.querySelector('#daily-demand'),
    annual = form.elements.demanda_anual;
  daily.disabled = !manual;
  const safety = form.elements.seguridad_metodo;
  safety.querySelector('[value="estadistico"]').disabled = manual;
  if (manual && safety.value === 'estadistico') safety.value = 'manual';
  form.elements.stock_seguridad.disabled = false; // Keep the saved contract, even when statistically calculated.
  form.elements.stock_seguridad.readOnly = safety.value === 'estadistico';
  form.elements.stock_seguridad.closest('label').hidden = safety.value === 'estadistico';
  form.elements.nivel_servicio.closest('label').hidden = safety.value !== 'estadistico';
  form.elements.nivel_servicio.disabled = false;
  const hint = form.querySelector('[data-demand-hint]');
  hint.textContent = manual
    ? 'Ingresas d; el sistema proyecta D = d × 365.'
    : 'Se calcula con las ventas del período; este valor no se edita.';
  const product = data.productos.find((p) => p.id === form.dataset.id);
  const target = form.querySelector('[data-planning-preview]');
  try {
    if (manual) {
      if (
        !daily.value ||
        !Number.isFinite(Number(daily.value)) ||
        Number(daily.value) <= 0
      )
        throw Error('Ingresa una demanda diaria mayor que cero.');
      annual.value = String(Math.round(Number(daily.value) * 365 * 100) / 100);
    } else {
      const days = Number(form.elements.periodo_dias.value);
      if (!Number.isInteger(days) || days < 7 || days > 365)
        throw Error('El período debe estar entre 7 y 365 días completos.');
      daily.value = String(
        Number(historyFor(data, product.id, days).mean.toPrecision(8)),
      );
    }
    const p = planningValues(form);
    // The note is required when saving; incomplete prose need not block numeric exploration.
    const previewParams = {
      ...p,
      supuestos:
        p.supuestos.length >= 10
          ? p.supuestos
          : 'Vista previa sin guardar; completar supuestos al aplicar.',
    };
    target.innerHTML = calculationView(data, product, previewParams, { preview: true });
    const saved = data.parametros_inventario?.find((x) => x.producto_id === product.id);
    const baseline = saved ? inventoryPlan(data, product, saved) : null;
    const draft = inventoryPlan(data, product, previewParams);
    form.querySelector('[data-planning-comparison]').innerHTML =
      `<h3>Vigente → vista previa</h3><p>Stock mínimo: <b>${n(baseline?.reorder, 0)} → ${n(draft.reorder, 0)}</b> paquetes.<br>EOQ: <b>${n(baseline?.eoq, 0)} → ${n(draft.eoq, 0)}</b> paquetes.<br>Compra ahora: <b>${n(baseline?.suggested, 0)} → ${n(draft.suggested, 0)}</b> paquetes.</p><small>Disponibles: ${draft.stock} paquetes, tomados del inventario cargado. Editar no registra compras ni altera existencias.</small>`;
  } catch (error) {
    target.innerHTML = `<p role="status" class="notice">${esc(error.message)}</p>`;
    form.querySelector('[data-planning-comparison]').innerHTML = '';
  }
}
