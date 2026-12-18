// ══════════════════════════════════════════════════════════════
// LABORATORIO — sección, órdenes, captura de resultados, adjuntos, PDF (servidor) y configuración
// Se instala solo: agrega la sección "Laboratorio" al menú y los botones a la ficha del paciente.
// ══════════════════════════════════════════════════════════════
(function () {
  const esc = vcEsc, $ = (id) => document.getElementById(id);
  const rol = () => (getUser() || {}).rol;
  const clin = () => ['propietario', 'veterinario'].includes(rol());
  const get = (p) => api(p, { headers: authHeaders() });
  const post = (p, b, m = 'POST') => api(p, { method: m, headers: authHeaders(), body: JSON.stringify(b) });
  const EST = { solicitada: ['Solicitada', 'b-grey'], muestra_tomada: ['Muestra tomada', 'b-accent'], en_proceso: ['En proceso', 'b-accent'],
    resultados_cargados: ['Resultados cargados', 'b-accent'], pendiente_revision: ['Pendiente de revisión', 'b-accent'], validada: ['Validada', 'b-primary'],
    entregada: ['Entregada', 'b-primary'], cancelada: ['Cancelada', 'b-danger'], borrador: ['No validado', 'b-accent'], validado: ['Validado', 'b-primary'], reemplazado: ['Reemplazado', 'b-grey'] };
  const bd = (e) => { const x = EST[e] || [e, 'b-grey']; return `<span class="badge ${x[1]}">${x[0]}</span>`; };
  const PEST = { no_realizado: 'No realizado', no_disponible: 'No disponible', muestra_insuficiente: 'Muestra insuficiente' };
  const refTxt = (a, b) => (a != null && b != null) ? `${+a} - ${+b}` : a != null ? `> ${+a}` : b != null ? `< ${+b}` : '—';
  const flagTxt = (f) => f === 'alto' ? '<b style="color:#c0392b;">ALTO</b>' : f === 'bajo' ? '<b style="color:#c0392b;">BAJO</b>' : '';
  let S = { id: null, d: null, pl: null, res: null };

  async function abrirPdf(path) {
    const w = window.open('', '_blank');
    try {
      const r = await fetch(API + path, { headers: { Authorization: 'Bearer ' + getToken() } });
      if (!r.ok) { const j = await r.json().catch(() => ({})); w && w.close(); toast(j.error || 'No se pudo generar el PDF', 'rojo'); return; }
      const u = URL.createObjectURL(await r.blob());
      if (w) w.location = u; else window.open(u);
    } catch (e) { w && w.close(); toast('Error de red', 'rojo'); }
  }

  function instalar(id, titulo, svg, onShow) {
    if ($('sec-' + id)) return;
    const nav = document.querySelector('.sidebar-nav'), cont = document.querySelector('.content');
    if (!nav || !cont) return;
    const b = document.createElement('button');
    b.className = 'nav-item'; b.dataset.sec = id; b.innerHTML = `<span class="ic"><svg viewBox="0 0 24 24">${svg}</svg></span> ${titulo}`;
    b.addEventListener('click', () => ir(id)); nav.appendChild(b);
    const s = document.createElement('section');
    s.className = 'section'; s.id = 'sec-' + id;
    s.innerHTML = `<div class="card"><div class="card-header"><h3>${titulo}</h3></div><div id="${id}_cont"></div></div>`;
    cont.appendChild(s);
    if (typeof titles !== 'undefined') titles[id] = titulo;
    const prev = window.ir;
    window.ir = function (sec) { prev(sec); if (sec === id) onShow(); if (sec === 'config' && rol() === 'propietario') configInstalar(); };
  }

  function modales() {
    if ($('mLab')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div class="modal-overlay" id="mLabP"><div class="modal" style="max-width:760px;"><button class="modal-close" onclick="cerrarModal('mLabP')">✕</button><div id="labp_body"></div></div></div>
      <div class="modal-overlay" id="mLab"><div class="modal" style="max-width:980px;"><button class="modal-close" onclick="cerrarModal('mLab')">✕</button><div id="lab_body"></div></div></div>`);
  }

  // ── Lista (sección) ─────────────────────────────────────────
  async function listaInit() {
    const box = $('laboratorio_cont'); modales();
    if (!$('ll_estado')) {
      box.innerHTML = `<div class="inv-toolbar">
        <input type="text" id="ll_q" placeholder="Buscar paciente, propietario o N.º de orden..." oninput="LAB.lista()">
        <select id="ll_estado" onchange="LAB.lista()"><option value="">Todos los estados</option>${Object.keys(EST).filter((k) => !['borrador', 'validado', 'reemplazado'].includes(k)).map((k) => `<option value="${k}">${EST[k][0]}</option>`).join('')}</select>
        <button class="btn btn-ghost btn-sm" onclick="LAB.lista()">⟳</button></div>
        <div class="table-wrap"><table><thead><tr><th>N.º</th><th>Fecha</th><th>Paciente</th><th>Propietario</th><th>Exámenes</th><th>Prioridad</th><th>Estado</th><th></th></tr></thead>
        <tbody id="ll_tb"><tr class="empty-row"><td colspan="8">Cargando...</td></tr></tbody></table></div>`;
    }
    LAB.lista();
  }
  let _t = null;
  function lista() {
    clearTimeout(_t);
    _t = setTimeout(async () => {
      const qs = new URLSearchParams({ estado: $('ll_estado').value, q: $('ll_q').value.trim() });
      const d = await get('/api/lab/ordenes?' + qs);
      const l = d.ok ? d.ordenes : [];
      $('ll_tb').innerHTML = l.length ? l.map((o) => `<tr>
        <td>${String(o.numero).padStart(5, '0')}</td><td>${esc(o.creada)}</td><td><b>${esc(o.paciente_nombre)}</b><br><small>${esc(o.especie || '')}</small></td>
        <td>${esc(o.cliente_nombre)}</td><td>${esc(o.examenes || '—')}</td>
        <td>${o.prioridad === 'urgente' ? '<span class="badge b-danger">Urgente</span>' : 'Normal'}</td><td>${bd(o.estado)}</td>
        <td><button class="btn btn-primary btn-sm" onclick="LAB.abrir(${o.id})">Abrir</button></td></tr>`).join('')
        : '<tr class="empty-row"><td colspan="8">No hay órdenes</td></tr>';
    }, 200);
  }

  // ── Nueva orden ─────────────────────────────────────────────
  async function nuevaOrden(pid, historiaId) {
    modales();
    const [c, p] = await Promise.all([get('/api/lab/catalogo'), get('/api/lab/paciente/' + pid)]);
    if (!c.ok || !p.ok) { toast(c.error || p.error || 'Error', 'rojo'); return; }
    S.nuevo = { pid, historiaId: historiaId || null };
    const grupos = {};
    c.catalogo.forEach((x) => (grupos[x.categoria || 'Otros'] = grupos[x.categoria || 'Otros'] || []).push(x));
    $('labp_body').innerHTML = `<h2>Nueva orden de laboratorio</h2>
      <p class="modal-sub">Paciente: <b>${esc(p.paciente.nombre)}</b> — Propietario: ${esc(p.paciente.cliente_nombre)}${historiaId ? ' · Consulta #' + historiaId : ''}</p>
      ${c.catalogo.length ? Object.entries(grupos).map(([g, l]) => `<div class="hp-form-t" style="margin-top:10px;">${esc(g)}</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:4px;">${l.map((x) => `<label class="hc-check"><input type="checkbox" class="lo_ex" value="${x.id}"> ${esc(x.nombre)}</label>`).join('')}</div>`).join('')
        : '<p class="hp-vacio">El catálogo está vacío. El propietario debe cargarlo en Configuración → Laboratorio.</p>'}
      <div class="form-row" style="margin-top:12px;">
        <div class="field"><label>Prioridad</label><select id="lo_prio"><option value="normal">Normal</option><option value="urgente">Urgente</option></select></div>
        <div class="field"><label>Indicaciones (ayuno, etc.)</label><input type="text" id="lo_inst"></div></div>
      <div class="field"><label>Motivo clínico</label><textarea id="lo_motivo" rows="2"></textarea></div>
      <div class="field"><label>Diagnóstico presuntivo / observaciones</label><textarea id="lo_diag" rows="2"></textarea></div>
      <button class="btn btn-primary btn-block" id="lo_btn" onclick="LAB.crearOrden()">Guardar orden</button>`;
    abrirModal('mLabP');
  }
  async function crearOrden() {
    const items = [...document.querySelectorAll('.lo_ex:checked')].map((x) => +x.value);
    if (!items.length) { toast('Selecciona al menos un examen', 'rojo'); return; }
    const btn = $('lo_btn'); btn.disabled = true;
    const d = await post('/api/lab/ordenes', { paciente_id: S.nuevo.pid, historia_id: S.nuevo.historiaId, items, prioridad: $('lo_prio').value,
      instrucciones: $('lo_inst').value, motivo: $('lo_motivo').value, diagnostico_presuntivo: $('lo_diag').value });
    btn.disabled = false;
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
    toast('Orden ' + String(d.numero).padStart(5, '0') + ' creada', 'verde');
    cerrarModal('mLabP'); abrir(d.id);
  }

  // ── Órdenes de un paciente ──────────────────────────────────
  async function abrirPaciente(pid) {
    modales();
    const d = await get('/api/lab/paciente/' + pid);
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
    $('labp_body').innerHTML = `<h2>Laboratorio — ${esc(d.paciente.nombre)}</h2><p class="modal-sub">Propietario: ${esc(d.paciente.cliente_nombre)}</p>
      ${clin() ? `<button class="btn btn-primary btn-sm" onclick="LAB.nueva(${pid})">+ Nueva orden</button>` : ''}
      <div class="table-wrap" style="margin-top:10px;"><table><thead><tr><th>N.º</th><th>Fecha</th><th>Exámenes</th><th>Estado</th><th></th></tr></thead><tbody>
      ${d.ordenes.length ? d.ordenes.map((o) => `<tr><td>${String(o.numero).padStart(5, '0')}</td><td>${esc(o.creada)}</td><td>${esc(o.examenes || '')}</td><td>${bd(o.estado)}</td>
        <td><button class="btn btn-ghost btn-sm" onclick="cerrarModal('mLabP');LAB.abrir(${o.id})">Abrir</button></td></tr>`).join('') : '<tr class="empty-row"><td colspan="5">Sin órdenes</td></tr>'}</tbody></table></div>`;
    abrirModal('mLabP');
  }

  // ── Detalle de la orden ─────────────────────────────────────
  async function abrir(id) { modales(); abrirModal('mLab'); $('lab_body').textContent = 'Cargando...'; await recargar(id); }
  async function recargar(id) {
    const d = await get('/api/lab/ordenes/' + (id || S.id));
    if (!d.ok) { $('lab_body').textContent = d.error || 'Error'; return; }
    S.d = d; S.id = d.orden.id; S.pl = null; S.res = null; render();
  }
  function tablaValores(vs) {
    const tabla = vs.filter((v) => v.tipo !== 'texto'), textos = vs.filter((v) => v.tipo === 'texto');
    return (tabla.length ? `<div class="table-wrap"><table><thead><tr><th>Parámetro</th><th>Resultado</th><th>Unidad</th><th>Referencia</th><th></th></tr></thead><tbody>
      ${tabla.map((v) => `<tr><td>${esc(v.nombre)}</td><td ${v.flag ? 'style="color:#c0392b;font-weight:700;"' : ''}>${v.estado_param ? PEST[v.estado_param] : esc(v.valor_txt)}</td><td>${esc(v.unidad)}</td><td>${refTxt(v.ref_min, v.ref_max)}</td><td>${flagTxt(v.flag)}</td></tr>`).join('')}</tbody></table></div>` : '')
      + textos.map((v) => `<div class="hp-bloque"><div class="hp-bl-t">${esc(v.nombre)}</div><div class="hp-bl-x">${v.estado_param ? PEST[v.estado_param] : esc(v.valor_txt)}</div></div>`).join('');
  }
  function render() {
    const { orden: o, items, resultados, adjuntos, puede_capturar: cap, clinico: cl } = S.d;
    const cerrada = o.estado === 'cancelada';
    let h = `<h2>Orden ${String(o.numero).padStart(5, '0')} ${bd(o.estado)} ${o.prioridad === 'urgente' ? '<span class="badge b-danger">Urgente</span>' : ''}</h2>
      <p class="modal-sub">${esc(o.paciente_nombre)} (${esc(o.especie || '')}) — Propietario: ${esc(o.cliente_nombre)} — Solicita: ${esc(o.veterinario_nombre || '—')} · ${esc(o.creada)}</p>
      <div class="hp-bloque"><div class="hp-bl-t">Exámenes</div><div class="hp-bl-x">${items.map((i) => esc(i.nombre)).join(' · ')}</div></div>`;
    if (!cap) return ($('lab_body').innerHTML = h + '<p class="hp-vacio">Puedes consultar el estado de la orden. Los resultados los ve el personal autorizado.</p>');
    if (o.motivo || o.diagnostico_presuntivo || o.instrucciones) h += `<div class="hp-bloque"><div class="hp-bl-t">Indicación clínica</div><div class="hp-bl-x">${esc(o.motivo || '')}${o.diagnostico_presuntivo ? '<br>Dx presuntivo: ' + esc(o.diagnostico_presuntivo) : ''}${o.instrucciones ? '<br>Indicaciones: ' + esc(o.instrucciones) : ''}</div></div>`;
    if (cerrada) h += `<div class="hp-bloque"><div class="hp-bl-t">Cancelada</div><div class="hp-bl-x">${esc(o.motivo_cancelacion || '')}</div></div>`;

    h += `<div class="hp-form"><div class="hp-form-t">Muestra</div>
      <div class="form-row"><div class="field"><label>Tipo</label><input id="lm_tipo" value="${esc(o.muestra_tipo)}"></div>
        <div class="field"><label>Fecha y hora de toma</label><input type="datetime-local" id="lm_fecha" value="${esc(o.muestra_txt || '')}"></div></div>
      <div class="form-row"><div class="field"><label>Sitio</label><input id="lm_sitio" value="${esc(o.muestra_sitio)}"></div>
        <div class="field"><label>Recolectada por</label><input id="lm_rec" value="${esc(o.muestra_recolector)}"></div></div>
      <div class="form-row"><div class="field"><label>Recipiente / anticoagulante</label><input id="lm_recip" value="${esc(o.muestra_recipiente)}"></div>
        <div class="field"><label>Calidad / observaciones</label><input id="lm_obs" value="${esc(o.muestra_obs)}"></div></div>
      ${cerrada ? '' : '<button class="btn btn-ghost btn-sm" onclick="LAB.guardarMuestra()">Guardar muestra</button>'}</div>`;

    h += '<div class="hp-form-t" style="margin-top:14px;">Resultados</div>';
    h += resultados.length ? resultados.map((r) => `<div class="hp-bloque ${r.estado === 'validado' ? 'ok' : ''}">
      <div class="hp-bl-t">${esc(r.plantilla_nombre)} · versión ${r.version} ${bd(r.estado)}</div>
      <small>Registró: ${esc(r.registrado_por_n || '—')} (${esc(r.registrado)})${r.validado ? ' · Validó: ' + esc(r.validado_por_n) + ' (' + esc(r.validado) + ')' : ''}${r.motivo_enmienda ? ' · Enmienda: ' + esc(r.motivo_enmienda) : ''}</small>
      ${tablaValores(r.valores)}
      ${r.observaciones ? `<div class="hp-bl-x"><b>Observaciones:</b> ${esc(r.observaciones)}</div>` : ''}${r.interpretacion ? `<div class="hp-bl-x"><b>Interpretación:</b> ${esc(r.interpretacion)}</div>` : ''}
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
        <button class="btn btn-ghost btn-sm" onclick="LAB.pdf(${r.id})">${r.estado === 'borrador' ? 'Vista previa PDF' : 'Descargar PDF'}</button>
        ${r.estado === 'borrador' && !cerrada ? `<button class="btn btn-ghost btn-sm" onclick="LAB.capturar(${r.plantilla_id},${r.id})">Editar borrador</button>` : ''}
        ${r.estado === 'borrador' && cl ? `<button class="btn btn-primary btn-sm" onclick="LAB.validar(${r.id})">✓ Validar informe</button>` : ''}
        ${r.estado === 'validado' && cl ? `<button class="btn btn-ghost btn-sm" onclick="LAB.enmendar(${r.id},${r.plantilla_id})">Enmendar (nueva versión)</button>` : ''}
      </div></div>`).join('') : '<p class="hp-vacio">Aún no hay resultados. Pueden cargarse a mano o adjuntando el informe del laboratorio externo.</p>';

    if (!cerrada) {
      const sug = [...new Set(items.map((i) => i.plantilla_id).filter(Boolean))];
      h += `<div class="hp-form"><div class="hp-form-t">Capturar resultados</div><div style="display:flex;gap:8px;">
        <select id="lr_pl" style="flex:1;"><option value="">Cargando plantillas...</option></select>
        <button class="btn btn-primary btn-sm" onclick="LAB.capturar(document.getElementById('lr_pl').value)">+ Capturar</button></div><div id="lab_form"></div></div>`;
      setTimeout(async () => {
        const d = await get('/api/lab/plantillas'); const sel = $('lr_pl'); if (!sel) return;
        const l = d.ok ? d.plantillas : [];
        sel.innerHTML = l.map((p) => `<option value="${p.id}" ${sug[0] === p.id ? 'selected' : ''}>${esc(p.nombre)}</option>`).join('') || '<option value="">Sin plantillas (configúralas)</option>';
      }, 0);
    }

    h += `<div class="hp-form"><div class="hp-form-t">Archivos adjuntos (PDF, JPG, PNG)</div>
      ${adjuntos.length ? adjuntos.map((a) => `<div class="hx-file"><a href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.nombre)}</a> <small>${esc(a.fecha)} · ${esc(a.usuario || '')}${a.descripcion ? ' · ' + esc(a.descripcion) : ''}</small></div>`).join('') : '<p class="hp-vacio" style="margin:0 0 8px;">Sin adjuntos.</p>'}
      <small style="color:var(--ink-soft);">Un adjunto no equivale a un resultado validado; se conserva siempre el archivo original.</small>
      <div class="form-row" style="margin-top:6px;"><div class="field"><input type="file" id="la_file" accept="application/pdf,image/jpeg,image/png"></div>
        <div class="field"><input type="text" id="la_desc" placeholder="Descripción (opcional)"></div></div>
      <button class="btn btn-ghost btn-sm" onclick="LAB.subir()">Subir archivo</button></div>`;

    h += `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;align-items:center;">
      ${['solicitada', 'muestra_tomada'].includes(o.estado) ? '<button class="btn btn-ghost btn-sm" onclick="LAB.estado(\'en_proceso\')">Marcar en proceso</button>' : ''}
      ${o.estado === 'validada' && cl ? '<button class="btn btn-primary btn-sm" onclick="LAB.estado(\'entregada\')">Marcar entregada</button>' : ''}
      ${cl && !['validada', 'entregada', 'cancelada'].includes(o.estado) ? '<button class="btn btn-danger btn-sm" onclick="LAB.cancelar()">Cancelar orden</button>' : ''}
      ${cl ? `<label class="hc-check" style="margin:0;"><input type="checkbox" ${o.compartible ? 'checked' : ''} onchange="LAB.compartir(this.checked)"> Informe compartible con el propietario (portal)</label>` : ''}</div>`;
    $('lab_body').innerHTML = h;
  }

  async function accion(p, b, m, ok) {
    const d = await post(p, b, m);
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return d; }
    if (ok) toast(ok, 'verde');
    await recargar(); return d;
  }
  const guardarMuestra = () => accion(`/api/lab/ordenes/${S.id}/muestra`, { tipo: $('lm_tipo').value, fecha_hora: $('lm_fecha').value, sitio: $('lm_sitio').value,
    recolector: $('lm_rec').value, recipiente: $('lm_recip').value, obs: $('lm_obs').value }, 'PUT', 'Muestra guardada');
  const estado = (e) => accion(`/api/lab/ordenes/${S.id}/estado`, { estado: e }, 'PUT', 'Estado actualizado');
  const cancelar = () => { const m = (prompt('Motivo de la cancelación:') || '').trim(); if (m) accion(`/api/lab/ordenes/${S.id}/estado`, { estado: 'cancelada', motivo: m }, 'PUT', 'Orden cancelada'); };
  const compartir = (v) => post(`/api/lab/ordenes/${S.id}/compartir`, { compartible: v }, 'PUT').then((d) => toast(d.ok ? 'Guardado' : d.error, d.ok ? 'verde' : 'rojo'));
  const validar = (id) => { if (confirm('¿Validar este informe? Después solo se podrá corregir con una enmienda (nueva versión).')) accion(`/api/lab/resultados/${id}/validar`, {}, 'PUT', 'Informe validado y guardado en PDF'); };
  async function enmendar(id, plId) {
    const m = (prompt('Motivo de la enmienda (obligatorio):') || '').trim(); if (!m) return;
    const d = await post(`/api/lab/resultados/${id}/enmendar`, { motivo: m });
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
    await recargar(); capturar(plId, d.id);
  }
  async function subir() {
    const f = $('la_file').files[0]; if (!f) { toast('Elige un archivo', 'rojo'); return; }
    const fd = new FormData(); fd.append('archivo', f); fd.append('descripcion', $('la_desc').value);
    const r = await fetch(API + `/api/lab/ordenes/${S.id}/adjuntos`, { method: 'POST', headers: { Authorization: 'Bearer ' + getToken() }, body: fd });
    const d = await r.json().catch(() => ({ ok: false, error: 'Error de red' }));
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
    toast('Archivo adjuntado', 'verde'); recargar();
  }

  // ── Captura ─────────────────────────────────────────────────
  async function capturar(plId, resId) {
    if (!plId) { toast('Elige una plantilla', 'rojo'); return; }
    const d = await get(`/api/lab/plantillas/${plId}?paciente_id=${S.d.orden.paciente_id}`);
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
    S.pl = d.plantilla; S.res = resId ? S.d.resultados.find((r) => r.id === +resId) : null;
    const val = {}; if (S.res) S.res.valores.forEach((v) => (val[v.param_id] = v));
    let sec = null;
    const filas = S.pl.params.map((p) => {
      const v = val[p.id] || {}; let cab = '';
      if (p.seccion !== sec) { sec = p.seccion; cab = `<tr><td colspan="5" style="background:#f4f8fb;font-weight:700;font-size:12px;">${esc(sec || 'General')}</td></tr>`; }
      if (p.tipo === 'texto') return cab + `<tr><td colspan="5"><label style="font-size:12.5px;font-weight:600;">${esc(p.nombre)}</label>
        <textarea id="lv_${p.id}" rows="2" style="width:100%;">${esc(v.valor_txt || '')}</textarea></td></tr>`;
      return cab + `<tr><td>${esc(p.nombre)}</td>
        <td><input id="lv_${p.id}" ${p.tipo === 'cualitativo' ? 'list="lab_dl"' : ''} value="${esc(v.valor_txt || '')}" style="width:110px;" oninput="LAB.flag(${p.id},${p.ref_min},${p.ref_max})"></td>
        <td>${esc(p.unidad)}</td><td>${refTxt(p.ref_min, p.ref_max)}</td>
        <td><span id="lf_${p.id}"></span> <select id="le_${p.id}" style="font-size:11px;"><option value="">—</option>${Object.entries(PEST).map(([k, l]) => `<option value="${k}" ${v.estado_param === k ? 'selected' : ''}>${l}</option>`).join('')}</select></td></tr>`;
    }).join('');
    $('lab_form').innerHTML = `<datalist id="lab_dl"><option value="Positivo"><option value="Negativo"></datalist>
      <h4 style="margin:12px 0 6px;">${esc(S.pl.nombre)}${S.res ? ' · editando borrador v' + S.res.version : ''}</h4>
      <div class="table-wrap"><table><thead><tr><th>Parámetro</th><th>Valor</th><th>Unidad</th><th>Referencia</th><th></th></tr></thead><tbody>${filas}</tbody></table></div>
      <div class="field"><label>Observaciones</label><textarea id="lr_obs" rows="2">${esc(S.res ? S.res.observaciones || '' : '')}</textarea></div>
      ${clin() ? `<div class="field"><label>Interpretación profesional</label><textarea id="lr_int" rows="2">${esc(S.res ? S.res.interpretacion || '' : '')}</textarea></div>` : ''}
      <button class="btn btn-primary" onclick="LAB.guardarRes()">Guardar como borrador</button>`;
    S.pl.params.forEach((p) => p.tipo === 'numerico' && flag(p.id, p.ref_min, p.ref_max));
  }
  function flag(id, mn, mx) {
    const el = $('lf_' + id), v = parseFloat(String(($('lv_' + id) || {}).value).replace(',', '.'));
    if (!el) return;
    el.innerHTML = isNaN(v) ? '' : (mn != null && v < mn) ? '<b style="color:#c0392b;">BAJO</b>' : (mx != null && v > mx) ? '<b style="color:#c0392b;">ALTO</b>' : '';
  }
  async function guardarRes() {
    const valores = S.pl.params.map((p) => ({ param_id: p.id, valor: ($('lv_' + p.id) || {}).value || '', estado_param: ($('le_' + p.id) || {}).value || '' }));
    const body = { plantilla_id: S.pl.id, valores, observaciones: $('lr_obs').value, interpretacion: $('lr_int') ? $('lr_int').value : '' };
    const d = S.res ? await post('/api/lab/resultados/' + S.res.id, body, 'PUT') : await post(`/api/lab/ordenes/${S.id}/resultados`, body);
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
    toast('Borrador guardado', 'verde'); recargar();
  }

  // ── Configuración (propietario) ─────────────────────────────
  function configInstalar() {
    if ($('lab_cfg')) { configInit('lab_cfg'); return; }
    const sec = $('sec-config'); if (!sec) return;
    sec.insertAdjacentHTML('beforeend', '<div class="card"><div class="card-header"><h3>Laboratorio</h3></div><div id="lab_cfg" style="padding:18px 22px;">Cargando...</div></div>');
    configInit('lab_cfg');
  }
  async function configInit(cid) {
    const d = await get('/api/lab/config'); const box = $(cid); if (!box) return;
    if (!d.ok) { box.textContent = d.error || 'Error'; return; }
    box.innerHTML = `<p style="color:var(--ink-soft);font-size:13px;margin:0 0 8px;">Los intervalos de referencia los define y revisa tu equipo veterinario; el sistema no trae rangos predeterminados.</p>
      <button class="btn btn-primary btn-sm" onclick="LAB.semilla()">Cargar plantillas y catálogo iniciales (CBC, bioquímica, texto libre)</button>
      <h4 style="margin:16px 0 6px;">Catálogo de exámenes</h4>
      <div class="form-row"><div class="field"><label>Nombre</label><input id="lc_n"></div><div class="field"><label>Categoría</label><input id="lc_c"></div>
        <div class="field"><label>Tipo de muestra</label><input id="lc_m"></div>
        <div class="field"><label>Plantilla</label><select id="lc_p"><option value="">— Ninguna —</option>${d.plantillas.map((p) => `<option value="${p.id}">${esc(p.nombre)}</option>`).join('')}</select></div></div>
      <button class="btn btn-ghost btn-sm" onclick="LAB.catAdd('${cid}')">+ Agregar examen</button>
      <div class="table-wrap" style="margin-top:8px;"><table><thead><tr><th>Examen</th><th>Categoría</th><th>Plantilla</th><th>Estado</th><th></th></tr></thead><tbody>
        ${d.catalogo.map((c) => `<tr><td>${esc(c.nombre)}</td><td>${esc(c.categoria)}</td><td>${esc(c.plantilla_nombre || '—')}</td><td>${c.activo ? 'Activo' : 'Inactivo'}</td>
          <td><button class="btn btn-ghost btn-sm" onclick="LAB.catToggle(${c.id},${c.activo ? 0 : 1},'${cid}')">${c.activo ? 'Desactivar' : 'Activar'}</button></td></tr>`).join('') || '<tr class="empty-row"><td colspan="5">Sin exámenes</td></tr>'}</tbody></table></div>
      <h4 style="margin:16px 0 6px;">Plantillas de resultados <button class="btn btn-ghost btn-sm" onclick="LAB.plAdd('${cid}')">+ Plantilla</button></h4>
      ${d.plantillas.map((p) => `<details style="margin-bottom:8px;border:1px solid var(--border);border-radius:10px;padding:8px 12px;"><summary><b>${esc(p.nombre)}</b> ${p.activo ? '' : '(inactiva)'} · ${p.params.length} parámetros</summary>
        <div style="margin:6px 0;"><button class="btn btn-ghost btn-sm" onclick="LAB.paramAdd(${p.id},'${cid}')">+ Parámetro</button>
          <button class="btn btn-ghost btn-sm" onclick="LAB.plToggle(${p.id},${p.activo ? 0 : 1},'${cid}')">${p.activo ? 'Desactivar' : 'Activar'} plantilla</button></div>
        <div class="table-wrap"><table><thead><tr><th>Sección</th><th>Parámetro</th><th>Unidad</th><th>Tipo</th><th>Intervalos de referencia</th></tr></thead><tbody>
        ${p.params.map((x) => `<tr style="${x.activo ? '' : 'opacity:.5;'}"><td>${esc(x.seccion)}</td><td>${esc(x.nombre)}</td><td>${esc(x.unidad)}</td><td>${x.tipo}</td>
          <td>${x.tipo === 'numerico' ? x.intervalos.map((i) => `<span class="badge b-grey">${esc(i.especie || 'Todas')}${i.sexo ? ' ' + esc(i.sexo) : ''}: ${refTxt(i.min_val, i.max_val)} <a href="#" onclick="LAB.intDel(${i.id},'${cid}');return false;">✕</a></span>`).join(' ') + ` <button class="btn btn-ghost btn-sm" onclick="LAB.intAdd(${x.id},'${cid}')">+ intervalo</button>` : '—'}</td></tr>`).join('')}</tbody></table></div></details>`).join('')}
      <h4 style="margin:16px 0 6px;">Personal de recepción con permiso para registrar resultados</h4>
      ${d.personal.map((u) => `<label class="hc-check"><input type="checkbox" ${u.puede_lab ? 'checked' : ''} onchange="LAB.perm(${u.id},this.checked)"> ${esc(u.nombre || u.email)}</label>`).join('') || '<p class="hp-vacio">No hay cuentas de recepción.</p>'}
      <small style="color:var(--ink-soft);">Pueden registrar resultados y adjuntos, pero solo el veterinario valida el informe.</small>`;
  }
  const cfg = async (p, b, m, cid, ok) => { const d = await post(p, b, m); if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; } if (ok) toast(ok, 'verde'); configInit(cid); };
  const ask = (t, def) => { const v = prompt(t, def || ''); return v === null ? null : v.trim(); };

  const LAB = window.LAB = {
    lista, abrir, nueva: nuevaOrden, crearOrden, abrirPaciente, guardarMuestra, estado, cancelar, compartir, validar, enmendar, subir, capturar, flag, guardarRes,
    pdf: (id) => abrirPdf(`/api/lab/resultados/${id}/pdf`),
    semilla: () => confirm('Se crearán las plantillas y exámenes iniciales sin intervalos de referencia. ¿Continuar?') && cfg('/api/lab/semilla', {}, 'POST', 'lab_cfg', 'Plantillas cargadas'),
    catAdd: (c) => cfg('/api/lab/catalogo', { nombre: $('lc_n').value, categoria: $('lc_c').value, tipo_muestra: $('lc_m').value, plantilla_id: $('lc_p').value || null }, 'POST', c, 'Examen agregado'),
    catToggle: (id, a, c) => cfg('/api/lab/catalogo/' + id, { activo: a }, 'PUT', c),
    plAdd: (c) => { const n = ask('Nombre de la plantilla:'); if (n) cfg('/api/lab/plantillas', { nombre: n }, 'POST', c, 'Plantilla creada'); },
    plToggle: (id, a, c) => cfg('/api/lab/plantillas/' + id, { activo: a }, 'PUT', c),
    paramAdd: (pl, c) => {
      const nombre = ask('Nombre del parámetro:'); if (!nombre) return;
      const unidad = ask('Unidad (opcional):', ''), seccion = ask('Sección (opcional):', ''), tipo = ask('Tipo: numerico, cualitativo o texto', 'numerico');
      cfg('/api/lab/params', { plantilla_id: pl, nombre, unidad, seccion, tipo }, 'POST', c, 'Parámetro agregado');
    },
    intAdd: (pid, c) => {
      const especie = ask('Especie (vacío = todas):', ''); if (especie === null) return;
      const sexo = ask('Sexo: Macho, Hembra o vacío = ambos', ''); if (sexo === null) return;
      const min = ask('Valor mínimo (vacío si no aplica):', ''), max = ask('Valor máximo (vacío si no aplica):', '');
      cfg('/api/lab/intervalos', { param_id: pid, especie, sexo, min_val: min, max_val: max }, 'POST', c, 'Intervalo agregado');
    },
    intDel: (id, c) => confirm('¿Eliminar este intervalo?') && api('/api/lab/intervalos/' + id, { method: 'DELETE', headers: authHeaders() }).then(() => configInit(c)),
    perm: (id, v) => post('/api/lab/permiso/' + id, { puede_lab: v }, 'PUT').then((d) => toast(d.ok ? 'Permiso actualizado' : d.error, d.ok ? 'verde' : 'rojo')),
  };

  // ── Instalación en la página ────────────────────────────────
  instalar('laboratorio', 'Laboratorio', '<path d="M10 2v7.5L4.5 19a2 2 0 0 0 1.8 3h11.4a2 2 0 0 0 1.8-3L14 9.5V2"/><path d="M8.5 2h7M7 16h10"/>', listaInit);
  if (typeof window.abrirFichaPaciente === 'function') {
    const prev = window.abrirFichaPaciente;
    window.abrirFichaPaciente = async function (id) {
      await prev(id);
      let w = $('fp_lc');
      if (!w) { const c = $('fp_contenido'); if (!c) return; c.insertAdjacentHTML('afterend', '<div id="fp_lc" style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;"></div>'); w = $('fp_lc'); }
      w.querySelectorAll('.fp_lab').forEach((b) => b.remove());
      w.insertAdjacentHTML('beforeend', `<button class="btn btn-ghost btn-sm fp_lab" onclick="LAB.abrirPaciente(${id})">Laboratorio</button>`);
    };
  }
  window.labNuevaOrden = nuevaOrden;
})();
