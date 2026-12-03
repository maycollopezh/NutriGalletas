import { averagesView, calculationView, syncPlanningPreview } from './calculo-visible.js';
import { isBusinessProduct, money } from '../../domain/domain.js';
import {
  inventoryDefaults,
  inventoryPlan,
} from '../../investigacion-operativa/plan-inventario.js';
import { productPhoto } from '../../ui/visuals.js';
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const num = (v, d = 1) =>
  v == null
    ? 'Sin estimación'
    : new Intl.NumberFormat('es-BO', { maximumFractionDigits: d }).format(v);
export const planningRows = (data) =>
  data.productos
    .filter((p) => p.activo && isBusinessProduct(p))
    .map((product) => ({
      product,
      plan: inventoryPlan(
        data,
        product,
        (data.parametros_inventario || []).find((p) => p.producto_id === product.id),
      ),
    }));
export function planningView(data, user, search = '') {
  if (data.planificacion_pendiente)
    return /* HTML */ `<div class="page-head"><h1>Comprar a tiempo</h1></div>
      <div class="notice">
        Falta activar las recomendaciones de compra. El administrador debe completar la
        configuración. Puedes seguir usando las demás secciones.
      </div>`;
  const all = planningRows(data),
    configured = all.filter((r) => r.plan.configured),
    needs = configured.filter((r) => r.plan.needsOrder);
  const rows = all
    .filter((r) =>
      (r.product.nombre + ' ' + r.product.codigo)
        .toLowerCase()
        .includes(search.toLowerCase()),
    )
    .sort((a, b) => Number(!!b.plan.needsOrder) - Number(!!a.plan.needsOrder));
  return /* HTML */ `<div class="page-head">
      <div>
        <span class="section-kicker">COMPRAR A TIEMPO</span>
        <h1>Que tus galletas no se agoten</h1>
        <p class="subtitle">
          Modelo de inventario: demanda, stock mínimo y cantidad económica de pedido.
        </p>
      </div>
    </div>
    <div class="planning-overview">
      <span><b>${needs.length}</b> por revisar</span
      ><span><b>${configured.length}</b> con recomendación</span
      ><span><b>${all.length - configured.length}</b> sin configurar</span>
    </div>
    <label class="field planning-search"
      >Buscar producto<input
        id="search"
        type="search"
        value="${esc(search)}"
        placeholder="Nombre o código"
    /></label>
    ${averagesView(
      data,
      rows.map((r) => r.product),
    )}
    <div class="recommendation-list">
      ${rows
        .map(
          ({ product: p, plan: r }) =>
            /* HTML */ `<article
              class="recommendation ${r.needsOrder ? 'needs-order' : ''}"
            >
              <div class="recommendation-main">
                <span class="plan-bag" aria-hidden="true"
                  ><svg viewBox="0 0 48 64">
                    <path d="M9 6h30v7H9zM12 13 6 28v30h36V28l-6-15" />
                    <circle cx="24" cy="39" r="11" />
                    <path d="M20 34h1m8 7h1m-10 3h1m5-8h1" /></svg
                ></span>
                <div class="recommendation-name">
                  <h2>
                    ${user.rol === 'administrador'
                      ? /* HTML */ `<button
                          class="plan-name-button"
                          data-action="plan-edit"
                          data-id="${p.id}"
                        >
                          ${esc(p.nombre)}
                        </button>`
                      : esc(p.nombre)}
                  </h2>
                  <small
                    >${money(p.precio_venta)} por
                    paquete${r.configured && r.parameters.unidades_en_camino
                      ? ` · ${r.parameters.unidades_en_camino} paquetes en camino`
                      : ''}</small
                  >
                </div>
                <div class="recommendation-daily">
                  <span>Demanda diaria</span
                  ><strong
                    >${r.daily == null
                      ? 'Sin estimación'
                      : num(r.daily, 2) + ' paquetes'}</strong
                  ><small
                    >${r.parameters?.demanda_fuente === 'historico'
                      ? 'Promedio de ' + r.historyDays + ' días completos'
                      : 'Estimación ingresada'}</small
                  ><span
                    >Stock mínimo automático:
                    <b
                      >${r.reorder == null
                        ? 'Sin estimación'
                        : num(r.reorder, 0) + ' paquetes'}</b
                    ></span
                  >
                </div>
                <div class="recommendation-stat">
                  <span>Disponibles</span><strong>${r.stock}</strong
                  ><small>paquetes</small>
                </div>
                <div class="recommendation-stat">
                  <span>Alcanzan para</span
                  ><strong
                    >${r.coverage == null
                      ? 'Sin estimación'
                      : num(r.coverage) + ' días'}</strong
                  ><small
                    >${r.coverage == null
                      ? 'Faltan datos de ventas'
                      : 'si se mantiene la venta estimada'}</small
                  >
                </div>
                <span class="badge ${r.needsOrder ? 'warn' : 'neutral'}"
                  >${!r.configured
                    ? 'Sin configurar'
                    : r.daily === 0
                      ? 'Faltan datos de ventas'
                      : r.needsOrder
                        ? r.suggested
                          ? 'Conviene reponer ahora'
                          : 'Revisar antes de comprar'
                        : r.parameters.unidades_en_camino && r.stock <= r.reorder
                          ? 'Hay paquetes en camino'
                          : 'Hay suficientes'}</span
                >
              </div>
              ${r.configured
                ? `<details class="iop-product-calculation"><summary>Ver modelo, fórmulas y datos de ${esc(p.nombre)}</summary>${calculationView(data, p, r.parameters)}</details>`
                : ''}
              ${r.configured
                ? /* HTML */ `<div class="recommendation-detail">
                    <details ${r.needsOrder ? 'open' : ''}>
                      <summary>¿Por qué esta sugerencia?</summary>
                      <p>
                        ${r.daily > 0
                          ? /* HTML */ `Se venden cerca de
                              <strong>${num(r.daily, 2)} paquetes al día</strong> y el
                              proveedor tarda ${r.parameters.plazo_entrega_dias} días. La
                              reserva es de ${num(r.safety, 0)} paquetes. Conviene revisar
                              la compra cuando lo disponible más lo que está en camino
                              llega a ${num(r.reorder, 0)} paquetes o menos.`
                          : 'No hay suficientes ventas en el período para estimar una compra. Revisa el historial o ingresa una estimación.'}
                      </p>
                      ${r.suggested > 0 && r.suggested < r.eoq
                        ? /* HTML */ `<p>
                            La cantidad sugerida se redujo para respetar el espacio
                            disponible o el tiempo antes del vencimiento.
                          </p>`
                        : ''}${r.needsOrder && !r.suggested && r.daily > 0
                        ? /* HTML */ `<p>
                            Revisa el espacio, los vencimientos y los paquetes en camino
                            antes de hacer otra compra.
                          </p>`
                        : ''}${r.coverage != null &&
                      r.stock > 0 &&
                      r.coverage < r.parameters.plazo_entrega_dias
                        ? /* HTML */ `<p>
                            Atención: los paquetes actuales podrían agotarse antes de que
                            llegue el proveedor.
                          </p>`
                        : ''}${r.parameters.demanda_fuente === 'historico'
                        ? /* HTML */ `<p>
                            La estimación usa días completos, incluidos los días sin
                            ventas. Un historial corto puede cambiar mucho la
                            recomendación.
                          </p>`
                        : ''}
                    </details>
                    <div class="suggested-quantity">
                      <span
                        >${r.suggested > 0
                          ? 'Cantidad sugerida'
                          : 'Compra sugerida'}</span
                      ><strong
                        >${r.suggested > 0
                          ? num(r.suggested, 0) + ' paquetes'
                          : 'Sin pedido por ahora'}</strong
                      >
                    </div>
                  </div>`
                : /* HTML */ `<p class="unconfigured-help">
                    El administrador puede configurar las ventas estimadas y los tiempos
                    de entrega de este producto.
                  </p>`}
            </article>`,
        )
        .join('') || '<p class="empty panel">No encontramos productos.</p>'}
    </div>
    <p class="inline-help">
      El sistema sugiere. Tú decides la compra. Revisa los vencimientos y el espacio antes
      de pedir.
    </p>`;
}
export function planningForm(data, id, useExample = false) {
  const product = data.productos.find((p) => p.id === id);
  if (!product) throw new Error('Producto no encontrado.');
  const p = (!useExample &&
    (data.parametros_inventario || []).find((p) => p.producto_id === id)) || {
    ...inventoryDefaults(),
    demanda_fuente: useExample ? 'manual' : 'historico',
  };
  const input = (key, label, min, max, step = 1, hint = '') =>
    /* HTML */ `<label class="field"
      >${label}<input
        name="${key}"
        type="number"
        required
        min="${min}"
        max="${max}"
        step="${step}"
        value="${p[key]}"
      />${hint ? /* HTML */ `<span class="field-hint">${hint}</span>` : ''}</label
    >`;
  const select = (key, label, values) =>
    /* HTML */ `<label class="field"
      >${label}<select name="${key}">
        ${values
          .map(
            ([v, l]) =>
              /* HTML */ `<option
                value="${v}"
                ${String(v) === String(p[key]) ? 'selected' : ''}
              >
                ${l}
              </option>`,
          )
          .join('')}
      </select></label
    >`;
  // The form is mounted by the app/modal after this function returns.
  if (typeof document !== 'undefined')
    queueMicrotask(() =>
      document.querySelectorAll('#planning-form').forEach((form) => {
        if (form.dataset.id === id) syncPlanningPreview(form, data);
      }),
    );
  return /* HTML */ `<p class="form-product-name">${esc(product.nombre)}</p>
    <p class="form-intro">
      Cambia un valor y observa el cálculo inmediatamente. La vista previa no modifica los
      datos guardados. «Aplicar a recomendaciones y alertas» sí actualiza la configuración
      del producto.
    </p>
    <form id="planning-form" data-id="${id}" class="iop-form">
      <div class="iop-source">
        ${select('demanda_fuente', '1. Origen de la demanda', [
          ['manual', 'Manual · ingresar valores para el modelo'],
          ['historico', 'Histórico · calcular con ventas registradas'],
        ])}
        ${input(
          'periodo_dias',
          'Período para los promedios (días)',
          7,
          365,
          1,
          'Días calendario completos hasta ayer, incluidos días sin ventas. En modo manual solo sirve para comparar el historial.',
        )}
      </div>
      <fieldset class="form-section">
        <legend class="sr-only">Ventas y entrega</legend>
        <div class="form-grid">
          <label class="field"
            >Venta estimada al día<span class="field-hint"
              >Demanda diaria (d), en paquetes.
              <span data-demand-hint>Elige el origen de la demanda.</span></span
            ><input
              id="daily-demand"
              type="number"
              min="0.00001"
              max="100000"
              step="any"
              required
              value="${p.demanda_anual / 365}" /><input
              type="hidden"
              name="demanda_anual"
              value="${p.demanda_anual}" /></label
          >${input(
            'plazo_entrega_dias',
            'Días que tarda el proveedor',
            1,
            365,
            1,
            'Plazo configurado por el administrador según lo acordado con el proveedor. No se mide automáticamente; revisa los supuestos del ejemplo.',
          )}${select('seguridad_metodo', '2. Reserva de seguridad', [
            ['manual', 'Manual · paquetes de reserva'],
            ['estadistico', 'Estadística · variabilidad de ventas'],
          ])}${input(
            'stock_seguridad',
            'Paquetes de reserva',
            0,
            100000,
            1,
            'La cantidad que quieres guardar como seguridad.',
          )}
        </div>
      </fieldset>
      <div class="form-grid primary-costs">
        ${input(
          'costo_pedido',
          'Costo de hacer un pedido (Bs)',
          0.01,
          999999,
          0.01,
          'Transporte y otros costos de realizar el pedido.',
        )}${input(
          'costo_mantenimiento_anual',
          'Costo anual de guardar un paquete (Bs)',
          0.01,
          999999,
          0.01,
          'Almacenaje y cuidado. No es el precio de compra.',
        )}${input(
          'capacidad_maxima',
          'Máximo que puedes almacenar (paquetes)',
          1,
          100000,
        )}
      </div>
      <details class="advanced-settings">
        <summary>Más ajustes de la recomendación</summary>
        <div class="form-grid">
          ${select('nivel_servicio', 'Nivel de protección de la reserva', [
            [0.9, '90 %'],
            [0.95, '95 %'],
            [0.975, '97,5 %'],
            [0.99, '99 %'],
          ])}${input(
            'vida_util_dias',
            'Días de duración al recibir el producto',
            1,
            3650,
            1,
            'Vida útil esperada hasta el vencimiento.',
          )}${input(
            'unidades_en_camino',
            'Paquetes que ya pediste y aún no llegan',
            0,
            100000,
            1,
            'Revisa esta cantidad. Se descuenta al registrar una recepción.',
          )}<label class="field full"
            >Nota sobre estas estimaciones<textarea
              name="supuestos"
              required
              minlength="10"
              maxlength="500"
            >
${esc(p.supuestos)}</textarea
            ><span class="field-hint"
              >Explica de dónde salen los valores, entre 10 y 500 caracteres.</span
            ></label
          >
        </div>
        <p class="field-hint">
          Para calcular la reserva según las ventas, elige Usar las ventas registradas. El
          nivel de protección es una referencia, no una garantía.
        </p>
      </details>
      <div class="iop-comparison" data-planning-comparison></div>
      <div data-planning-preview>
        ${calculationView(data, product, p, { preview: true })}
      </div>
      <p class="form-error" role="alert"></p>
      <div class="form-actions">
        <button type="button" data-action="plan-example" data-id="${id}">
          Usar ejemplo ficticio</button
        ><button type="button" data-action="close">Cancelar</button
        ><button class="primary">Aplicar a recomendaciones y alertas</button>
      </div>
    </form>`;
}
