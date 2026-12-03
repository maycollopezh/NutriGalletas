# Exposición IOP: modos manual e histórico

## Dónde se ve

En **Comprar a tiempo** se presenta una tabla de promedios de todos los productos (respetando la búsqueda), con fechas, paquetes vendidos, número de días, promedio diario y proyección anual. Cada tarjeta tiene **Ver modelo, fórmulas y datos**, usando su configuración vigente.

El administrador puede seleccionar un producto y usar el panel **Explorar el modelo de inventario**. Almacén puede consultar los resultados y su desarrollo, con los permisos que ya tenía.

## Dos fuentes explícitas

- **Manual**: se escribe una demanda diaria positiva. El sistema convierte D = d × 365. El promedio histórico sigue disponible como referencia, sin sustituir la demanda manual.
- **Histórico**: el sistema suma las ventas del producto durante N días calendario completos hasta ayer. Calcula d = suma / N y D = d × 365. Incluye días sin ventas. La demanda diaria aparece calculada y no editable. Cambiar N vuelve a calcular el promedio, la desviación y los resultados.

El período puede variar entre 7 y 365 días. Los datos provienen de las ventas agregadas cargadas desde Supabase; el modo demostración usa sus registros locales. Si no hay ventas, se informa que no existe demanda estimable; no se inventa una recomendación.

## Desarrollo del modelo

1. Demanda diaria, con los valores sustituidos.
2. Proyección anual (no ventas anuales observadas).
3. Reserva SS ingresada o estadística: techo(z × s × raíz(L)). La reserva estadística requiere modo histórico; se muestra la desviación muestral s.
4. Stock mínimo / punto de pedido R = techo(d × L + SS).
5. EOQ Q* = raíz(2DS/H). El modelo compara piso y techo para elegir paquetes enteros de menor costo anual.
6. Posición = disponibles + en camino. Se sugiere comprar si posición ≤ R; la cantidad se limita por EOQ, capacidad y vida útil.
7. Cobertura = disponibles / d; costo anual relevante = (D/Q)S + (Q/2 + SS)H. Este costo no incluye compra de mercancía.

El desplegable de datos muestra cada día, los ceros, la suma, el promedio y la desviación. Los cálculos usan precisión completa; la interfaz redondea solo su presentación.

## Explorar y aplicar

Cambiar campos recalcula una **vista previa sin guardar**, utilizando `inventoryPlan`, exactamente el mismo coordinador del modelo existente. Muestra **Vigente → vista previa** para stock mínimo, EOQ y compra sugerida. Las existencias provienen del inventario cargado: no se registran compras ni ventas.

**Aplicar a recomendaciones y alertas** guarda los parámetros del producto mediante el mecanismo existente. Actualiza las recomendaciones y el mínimo automático usado en las vistas/alertas. No es un botón de simulación: cambia la configuración operativa. El ejemplo ficticio solo rellena el formulario; no se aplica solo.

Una forma de exponer es cambiar d, luego L o SS, y señalar cómo cambia R. Después cambiar S o H y observar Q*. Pasar a histórico y cambiar el período permite explicar el promedio y su efecto en ambos resultados. No hace falta alterar ventas reales para mostrar sensibilidad.

## Archivos

- `src/features/inventario/calculo-visible.js`: presentación de fórmulas, promedios y sincronización de vista previa.
- `src/features/inventario/planificacion.js`: tarjetas, tabla y formulario.
- `src/investigacion-operativa/demanda.js`: promedio y desviación.
- `src/investigacion-operativa/reposicion.js`: reserva, punto de pedido y restricciones.
- `src/investigacion-operativa/eoq.js`: cantidad económica y costo anual.
- `src/investigacion-operativa/plan-inventario.js`: coordinador del modelo.

No cambia el esquema de Supabase ni requiere migración. Los plazos de entrega, costos, capacidad, vida útil y tránsito siguen siendo parámetros declarados; no se presentan como mediciones automáticas. El historial puede ser incompleto y no refleja demanda perdida durante agotamientos. La recomendación es apoyo a la decisión bajo los supuestos del modelo.
