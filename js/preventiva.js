// ══════════════════════════════════════════════════════════════
// MEDICINA PREVENTIVA — ficha por paciente, lista de pendientes y configuración
// ══════════════════════════════════════════════════════════════
(function () {
  const esc = vcEsc;
  const rol = () => (getUser() || {}).rol;
  const escribe = () => ['propietario', 'veterinario'].includes(rol());
  const ESTADO = { vencida: ['Vencida', 'b-danger'], pendiente_hoy: ['Pendiente hoy', 'b-accent'], proxima: ['Próxima', 'b-primary'],
    futura: ['Programada', 'b-grey'], aplicada: ['Aplicada', 'b-primary'], cancelada: ['Cancelada', 'b-grey'], anulada: ['Anulada', 'b-danger'] };
  const CONT = { pendiente: 'Pendiente de contactar', mensaje_enviado: 'Mensaje enviado', confirmado: 'Confirmado',
    cita_agendada: 'Cita agendada', sin_respuesta: 'Sin respuesta' };
  const badge = e => { const x = ESTADO[e] || [e, 'b-grey']; return `<span class="badge ${x[1]}">${x[0]}</span>`; };
  const post = (p, b, m = 'POST') => api(p, { method: m, headers: authHeaders(), body: JSON.stringify(b) });
  const $ = id => document.getElementById(id);
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const sumar = (f, d) => { const x = new Date(f + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10); };
  const ahoraLocalInput = () => { const f = new Date(); f.setMinutes(f.getMinutes() - f.getTimezoneOffset()); return f.toISOString().slice(0, 16); };
  const tel = raw => { let n = String(raw || '').replace(/\D/g, ''); if (!n) return ''; if (n.startsWith('593')) return n; if (n.startsWith('0')) n = n.slice(1); return '593' + n; };
  const nombreTipo = t => t === 'vacuna' ? 'Vacunación' : 'Desparasitación';

  let S = { pid: null, tipo: 'vacuna', historia_id: null, data: null, protocolos: [], prog: null, onClose: null };

  function asegurarModales() {
    if ($('mPrev')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div class="modal-overlay" id="mPrev"><div class="modal" style="max-width:900px;">
        <button class="modal-close" onclick="cerrarModal('mPrev')">✕</button><div id="prev_body">Cargando...</div></div></div>
      <div class="modal-overlay" id="mPrevCont"><div class="modal" style="max-width:440px;">
        <button class="modal-close" onclick="cerrarModal('mPrevCont')">✕</button>
        <h2>Registrar contacto</h2>
        <p class="modal-sub">Contactar al propietario no marca la dosis como aplicada.</p>
        <input type="hidden" id="pc_id">
        <div class="field"><label>Resultado</label><select id="pc_res">${Object.entries(CONT).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div>
        <div class="field"><label>Nota (opcional)</label><input type="text" id="pc_nota" maxlength="255"></div>
        <button class="btn btn-primary btn-block" onclick="prevGuardarContacto()">Guardar</button></div></div>`);
  }

  // ── Ficha del paciente ──────────────────────────────────────
  window.prevAbrir = async function (pid, opts = {}) {
    asegurarModales();
    S = { ...S, pid, historia_id: opts.historia_id || null, tipo: opts.tipo || 'vacuna', prog: null, onClose: opts.onClose || null };
    $('prev_body').innerHTML = 'Cargando...';
    abrirModal('mPrev');
    await prevRecargar();
  };
  async function prevRecargar() {
    const [d, pr] = await Promise.all([api('/api/prev/paciente/' + S.pid, { headers: authHeaders() }),
      api('/api/prev/protocolos?activo=1', { headers: authHeaders() })]);
    if (!d.ok) { $('prev_body').innerHTML = `<p>${esc(d.error || 'Error')}</p>`; return; }
    S.data = d; S.protocolos = pr.ok ? pr.protocolos : [];
    prevRender();
  }
  window.prevTab = t => { S.tipo = t; prevRender(); };

  function prevRender() {
    const d = S.data, p = d.paciente, t = S.tipo;
    const aps = d.aplicaciones.filter(a => a.tipo === t);
    const pgs = d.programaciones.filter(x => x.tipo === t);
    const abiertas = pgs.filter(x => ['programada', 'reprogramada'].includes(x.estado));
    const rep = id => d.reprogramaciones.filter(r => r.programacion_id === id);
    $('prev_body').innerHTML = `
      <h2>Medicina preventiva — ${esc(p.nombre)}</h2>
      <p class="modal-sub">${esc(p.especie || '')}${p.raza ? ' · ' + esc(p.raza) : ''} — Propietario: ${esc(p.cliente_nombre)}</p>
      <div class="ficha-tabs">
        <button class="ficha-tab-btn ${t === 'vacuna' ? 'active' : ''}" onclick="prevTab('vacuna')">Vacunación</button>
        <button class="ficha-tab-btn ${t === 'desparasitacion' ? 'active' : ''}" onclick="prevTab('desparasitacion')">Desparasitación</button>
      </div>
      ${escribe() ? `<div style="margin:10px 0;"><button class="btn btn-primary btn-sm" onclick="prevForm()">+ Registrar aplicación</button>
        <button class="btn btn-ghost btn-sm" onclick="prevProgramarSola()">+ Programar dosis</button></div>` : ''}
      <div id="prev_form"></div>

      <h4 style="margin:14px 0 6px;">Próximas dosis y pendientes (${abiertas.length})</h4>
      ${abiertas.length ? `<div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Estado</th><th>Qué se espera</th><th>Contacto</th><th></th></tr></thead><tbody>
        ${abiertas.map(x => `<tr>
          <td>${fmtFecha(x.fecha_confirmada)}${x.fecha_sugerida && x.fecha_sugerida !== x.fecha_confirmada ? `<br><small>sugerida ${fmtFecha(x.fecha_sugerida)}</small>` : ''}</td>
          <td>${badge(x.estado_calc)}${x.estado === 'reprogramada' ? ' <span class="badge b-accent">Reprogramada</span>' : ''}</td>
          <td>${esc(x.descripcion)}${x.etapa ? `<br><small>${esc(x.etapa)}</small>` : ''}
            ${rep(x.id).map(r => `<br><small>${fmtFecha(r.fecha_anterior)} → ${fmtFecha(r.fecha_nueva)} · ${esc(r.motivo)} (${esc(r.usuario || '')})</small>`).join('')}</td>
          <td>${x.ultimo_contacto ? esc(CONT[x.ultimo_contacto]) : '—'}</td>
          <td><div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-ghost btn-sm" onclick="prevContacto(${x.id})">Contacto</button>
            ${escribe() ? `<button class="btn btn-primary btn-sm" onclick="prevForm(${x.id})">Aplicar</button>
              <button class="btn btn-ghost btn-sm" onclick="prevReprogramar(${x.id})">Reprogramar</button>
              <button class="btn btn-danger btn-sm" onclick="prevCancelar(${x.id})">Cancelar</button>` : ''}
          </div></td></tr>`).join('')}</tbody></table></div>` : '<p class="hp-vacio">No hay dosis programadas.</p>'}

      <h4 style="margin:16px 0 6px;">Historial de aplicaciones (${aps.length})</h4>
      ${aps.length ? `<div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Producto</th>${escribe() ? '<th>Dosis</th><th>Lote / caduc.</th><th>Veterinario</th>' : ''}<th>Estado</th><th></th></tr></thead><tbody>
        ${aps.map(a => `<tr style="${a.estado === 'anulada' ? 'opacity:.5;' : ''}">
          <td>${esc(a.aplicada_at)}</td>
          <td>${esc(a.producto_nombre)}${a.cobertura ? `<br><small>${esc(a.cobertura)}</small>` : ''}${a.historia_id ? `<br><small>Consulta #${a.historia_id}</small>` : ''}</td>
          ${escribe() ? `<td>${esc(a.dosis)} ${esc(a.unidad)}${a.via ? ' · ' + esc(a.via) : ''}${a.sitio ? ' · ' + esc(a.sitio) : ''}</td>
            <td>${esc(a.lote) || '—'}${a.caducidad ? ' / ' + fmtFecha(a.caducidad) : ''}</td><td>${esc(a.veterinario_nombre) || '—'}</td>` : ''}
          <td>${badge(a.estado)}${a.motivo_anulacion ? `<br><small>${esc(a.motivo_anulacion)}</small>` : ''}</td>
          <td>${escribe() && a.estado === 'aplicada' ? `<button class="btn btn-danger btn-sm" onclick="prevAnular(${a.id})">Anular</button>` : ''}</td>
        </tr>`).join('')}</tbody></table></div>` : '<p class="hp-vacio">Sin aplicaciones registradas.</p>'}`;
  }

  // ── Formulario de aplicación ────────────────────────────────
  window.prevForm = function (progId) {
    S.prog = progId || null;
    const t = S.tipo, vac = t === 'vacuna', p = S.data.paciente;
    const pendientes = S.data.programaciones.filter(x => x.tipo === t && ['programada', 'reprogramada'].includes(x.estado))
      .sort((a, b) => a.fecha_confirmada.localeCompare(b.fecha_confirmada));
    if (!S.prog && pendientes.length) S.prog = pendientes[0].id;
    const prot = S.protocolos.filter(x => x.tipo === t && (!x.especie || norm(x.especie) === norm(p.especie)));
    const inp = (id, l, ph = '', tipo = 'text') => `<div class="field"><label>${l}</label><input type="${tipo}" id="${id}" placeholder="${ph}" ${tipo === 'number' ? 'step="0.01"' : ''}></div>`;
    $('prev_form').innerHTML = `
      <div class="hp-form"><div class="hp-form-t">Nueva aplicación de ${vac ? 'vacuna' : 'desparasitante'}</div>
        <div class="field"><label>Cumple esta programación (opcional)</label>
          <select id="pv_prog"><option value="">— Ninguna (aplicación libre) —</option>
            ${pendientes.map(x => `<option value="${x.id}" ${x.id === S.prog ? 'selected' : ''}>${fmtFecha(x.fecha_confirmada)} — ${esc(x.descripcion)}</option>`).join('')}</select></div>
        <div class="form-row">
          <div class="field"><label>${vac ? 'Vacuna' : 'Producto'} *</label><input type="text" id="pv_nombre" list="pv_dl" autocomplete="off" onchange="prevAutoProd(this.value)"><datalist id="pv_dl"></datalist></div>
          ${vac ? inp('pv_cobertura', 'Enfermedad / cobertura') : inp('pv_activo', 'Principio activo')}
        </div>
        <div class="form-row">${inp('pv_fabricante', 'Fabricante / laboratorio')}${inp('pv_present', 'Presentación')}</div>
        <div class="form-row">${vac ? '' : inp('pv_conc', 'Concentración')}${inp('pv_dosis', 'Dosis * (la valida el veterinario)')}${inp('pv_unidad', 'Unidad', 'ml, mg, tab...')}</div>
        <div class="form-row">${inp('pv_via', 'Vía', 'SC, IM, oral...')}${vac ? inp('pv_sitio', 'Sitio de aplicación') : inp('pv_cant', 'Cantidad / unidades usadas', '', 'number')}</div>
        <div class="form-row">${inp('pv_lote', 'Lote')}<div class="field"><label>Caducidad</label><input type="date" id="pv_cad"></div></div>
        <div class="form-row">
          <div class="field"><label>Fecha y hora *</label><input type="datetime-local" id="pv_fecha" value="${ahoraLocalInput()}" oninput="prevSug()"></div>
          ${inp('pv_peso', 'Peso actual (kg)', '', 'number')}
        </div>
        <div class="field"><label>Observaciones</label><textarea id="pv_obs" rows="2"></textarea></div>
        <div class="field"><label>Reacción posterior (si corresponde)</label><textarea id="pv_reac" rows="2"></textarea></div>

        <label class="hc-check"><input type="checkbox" id="pv_prox" onchange="prevToggleProx()"> Programar próxima dosis</label>
        <div id="pv_prox_w" style="display:none;margin-top:8px;">
          <div class="form-row">
            <div class="field"><label>Protocolo / intervalo</label><select id="pv_protocolo" onchange="prevSug()">
              <option value="">— Fecha manual —</option>${prot.map(x => `<option value="${x.id}" data-d="${x.intervalo_dias}">${esc(x.nombre)} (${x.intervalo_dias} días)</option>`).join('')}</select></div>
            <div class="field"><label>Fecha confirmada (editable)</label><input type="date" id="pv_pfecha"></div>
          </div>
          <div class="form-row">${inp('pv_pdesc', 'Qué se aplicará', 'Ej. Refuerzo')}${inp('pv_petapa', 'Etapa del esquema (opcional)')}</div>
          <small id="pv_sug_txt" style="color:var(--ink-soft);"></small>
        </div>
        <div style="margin-top:12px;display:flex;gap:8px;">
          <button class="btn btn-primary" id="pv_btn" onclick="prevGuardar()">Guardar aplicación</button>
          <button class="btn btn-ghost" onclick="$('prev_form').innerHTML=''">Cancelar</button></div>
      </div>`;
    window.$ = $; // usado por el botón cancelar
    asegurarProductos();
  };
  let _prods = null;
  async function asegurarProductos() {
    if (!_prods) { const d = await api('/api/productos', { headers: authHeaders() }); _prods = d.ok ? d.productos.filter(p => p.activo != 0) : []; }
    const dl = $('pv_dl'); if (dl) dl.innerHTML = _prods.map(p => `<option value="${esc(p.nombre)}">`).join('');
  }
  window.prevAutoProd = function (n) {
    const p = (_prods || []).find(x => norm(x.nombre) === norm(n)); if (!p) return;
    const set = (id, v) => { const el = $(id); if (el && v && !el.value.trim()) el.value = v; };
    set('pv_fabricante', p.marca); set('pv_present', p.presentacion);
  };
  window.prevToggleProx = function () { $('pv_prox_w').style.display = $('pv_prox').checked ? '' : 'none'; prevSug(); };
  window.prevSug = function () {
    const sel = $('pv_protocolo'); if (!sel || !$('pv_prox').checked) return;
    const d = parseInt(sel.selectedOptions[0]?.dataset.d || 0), base = ($('pv_fecha').value || '').slice(0, 10);
    if (d && base) { $('pv_pfecha').value = sumar(base, d); $('pv_sug_txt').textContent = `Fecha sugerida: ${fmtFecha(sumar(base, d))}. Puedes corregirla antes de guardar.`; }
    else $('pv_sug_txt').textContent = 'Indica la fecha manualmente.';
    if (!$('pv_pdesc').value) $('pv_pdesc').value = $('pv_nombre').value ? 'Siguiente dosis: ' + $('pv_nombre').value : '';
  };
  window.prevGuardar = async function () {
    const v = id => ($(id)?.value || '').trim(), vac = S.tipo === 'vacuna';
    const p = (_prods || []).find(x => norm(x.nombre) === norm(v('pv_nombre')));
    const body = {
      paciente_id: S.pid, historia_id: S.historia_id, tipo: S.tipo, producto_id: p ? p.id : null, producto_nombre: v('pv_nombre'),
      cobertura: vac ? v('pv_cobertura') : '', principio_activo: vac ? '' : v('pv_activo'), fabricante: v('pv_fabricante'),
      presentacion: v('pv_present'), concentracion: vac ? '' : v('pv_conc'), dosis: v('pv_dosis'), unidad: v('pv_unidad'), via: v('pv_via'),
      sitio: vac ? v('pv_sitio') : '', cantidad_usada: vac ? null : v('pv_cant'), lote: v('pv_lote'), caducidad: v('pv_cad') || null,
      aplicada_at: v('pv_fecha'), peso_kg: v('pv_peso'), observaciones: v('pv_obs'), reaccion: v('pv_reac'),
      programacion_id: v('pv_prog') || null,
    };
    if ($('pv_prox').checked) body.proxima = { activar: true, protocolo_id: v('pv_protocolo') || null, fecha_confirmada: v('pv_pfecha') || null,
      descripcion: v('pv_pdesc') || v('pv_nombre'), etapa: v('pv_petapa') };
    if (!body.producto_nombre || !body.dosis) { toast('Producto y dosis son obligatorios', 'rojo'); return; }
    const btn = $('pv_btn'); btn.disabled = true;
    try {
      const d = await post('/api/prev/aplicaciones', body);
      if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
      toast('Aplicación registrada', 'verde');
      await prevRecargar();
    } finally { btn.disabled = false; }
  };
  window.prevProgramarSola = function () {
    const t = S.tipo, p = S.data.paciente;
    const prot = S.protocolos.filter(x => x.tipo === t && (!x.especie || norm(x.especie) === norm(p.especie)));
    $('prev_form').innerHTML = `<div class="hp-form"><div class="hp-form-t">Programar ${nombreTipo(t).toLowerCase()}</div>
      <div class="form-row"><div class="field"><label>Qué se aplicará *</label><input type="text" id="ps_desc"></div>
        <div class="field"><label>Etapa (opcional)</label><input type="text" id="ps_etapa"></div></div>
      <div class="form-row"><div class="field"><label>Protocolo / intervalo</label><select id="ps_prot"><option value="">— Fecha manual —</option>
        ${prot.map(x => `<option value="${x.id}">${esc(x.nombre)} (${x.intervalo_dias} días)</option>`).join('')}</select></div>
        <div class="field"><label>Fecha confirmada</label><input type="date" id="ps_fecha"></div></div>
      <small style="color:var(--ink-soft);">Si eliges protocolo sin fecha, se calcula desde hoy.</small>
      <div style="margin-top:10px;"><button class="btn btn-primary" onclick="prevGuardarProg()">Programar</button></div></div>`;
  };
  window.prevGuardarProg = async function () {
    const v = id => ($(id)?.value || '').trim();
    const d = await post('/api/prev/programaciones', { paciente_id: S.pid, tipo: S.tipo, descripcion: v('ps_desc'), etapa: v('ps_etapa'),
      protocolo_id: v('ps_prot') || null, fecha_confirmada: v('ps_fecha') || null });
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
    toast('Dosis programada', 'verde'); await prevRecargar();
  };

  window.prevReprogramar = async function (id) {
    const f = (prompt('Nueva fecha (AAAA-MM-DD):') || '').trim(); if (!f) return;
    const m = (prompt('Motivo de la reprogramación:') || '').trim(); if (!m) return;
    const d = await post(`/api/prev/programaciones/${id}/reprogramar`, { fecha_nueva: f, motivo: m }, 'PUT');
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
    toast('Dosis reprogramada', 'verde'); await refrescarTodo();
  };
  window.prevCancelar = async function (id) {
    const m = (prompt('Motivo de la cancelación:') || '').trim(); if (!m) return;
    const d = await post(`/api/prev/programaciones/${id}/cancelar`, { motivo: m }, 'PUT');
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
    toast('Programación cancelada', 'verde'); await refrescarTodo();
  };
  window.prevAnular = async function (id) {
    const m = (prompt('Motivo de la anulación:') || '').trim(); if (!m) return;
    const d = await post(`/api/prev/aplicaciones/${id}/anular`, { motivo: m }, 'PUT');
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
    toast('Aplicación anulada', 'verde'); await prevRecargar();
  };

  // ── Contacto ────────────────────────────────────────────────
  let _contCb = null;
  window.prevContacto = function (id, cb) {
    asegurarModales(); _contCb = cb || null;
    $('pc_id').value = id; $('pc_res').value = 'mensaje_enviado'; $('pc_nota').value = '';
    abrirModal('mPrevCont');
  };
  window.prevGuardarContacto = async function () {
    const d = await post(`/api/prev/programaciones/${$('pc_id').value}/contacto`, { resultado: $('pc_res').value, nota: $('pc_nota').value });
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
    toast('Contacto registrado', 'verde'); cerrarModal('mPrevCont');
    if (_contCb) _contCb(); else if (S.data && $('mPrev').classList.contains('open')) await prevRecargar();
  };
  async function refrescarTodo() { if ($('mPrev')?.classList.contains('open')) await prevRecargar(); if (_pendCont) prevPendientesInit(_pendCont); }

  // ── Lista de pendientes ─────────────────────────────────────
  let _pendCont = null, _pendList = [];
  window.prevPendientesInit = async function (contId) {
    _pendCont = contId; asegurarModales();
    const box = $(contId); if (!box) return;
    if (!$('pp_estado')) {
      box.innerHTML = `<div class="inv-toolbar">
        <input type="text" id="pp_q" placeholder="Buscar paciente, propietario o teléfono..." oninput="prevPendRecargar()">
        <select id="pp_estado" onchange="prevPendRecargar()"><option value="activas">Vencidas, hoy y próximas</option><option value="vencida">Solo vencidas</option>
          <option value="pendiente_hoy">Pendientes hoy</option><option value="proxima">Próximas</option><option value="futura">Más adelante</option><option value="todas">Todas</option></select>
        <select id="pp_tipo" onchange="prevPendRecargar()"><option value="">Vacunas y desparasitaciones</option><option value="vacuna">Vacunación</option><option value="desparasitacion">Desparasitación</option></select>
        <button class="btn btn-ghost btn-sm" onclick="prevPendRecargar()">⟳</button></div>
               <div class="table-wrap"><table><thead><tr><th>Fecha</th>${escribe() ? '<th>Lote</th>' : ''}<th>Estado</th><th>Paciente</th><th>Propietario</th><th>Dosis</th><th>Contacto</th><th></th></tr></thead>
        <tbody id="pp_tb"><tr class="empty-row"><td colspan="8">Cargando...</td></tr></tbody></table></div>`;
    }
    prevPendRecargar();
  };
  let _ppT = null;
  window.prevPendRecargar = function () {
    clearTimeout(_ppT);
    _ppT = setTimeout(async () => {
      const qs = new URLSearchParams({ estado: $('pp_estado').value, tipo: $('pp_tipo').value, q: $('pp_q').value.trim() });
      const d = await api('/api/prev/pendientes?' + qs, { headers: authHeaders() });
      _pendList = d.ok ? d.pendientes : [];
      $('pp_tb').innerHTML = _pendList.length ? _pendList.map((x, i) => `<tr>
        <td>${fmtFecha(x.fecha_confirmada)}</td>${escribe() ? `<td>${esc(x.lote) || '—'}</td>` : ''}<td>${badge(x.estado_calc)}</td>
        <td><a href="#" onclick="prevAbrir(${x.paciente_id},{tipo:'${x.tipo}'});return false;" style="font-weight:700;text-decoration:none;">${esc(x.paciente_nombre)}</a></td>
        <td>${esc(x.cliente_nombre)}<br><small>${esc(x.cliente_telefono || '')}</small></td>
        <td>${nombreTipo(x.tipo)}<br><small>${esc(x.descripcion)}</small></td>
        <td>${x.ultimo_contacto ? esc(CONT[x.ultimo_contacto]) : '—'}</td>
        <td><div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn btn-ghost btn-sm" onclick="prevWhatsapp(${i})" style="color:#25D366;font-weight:700;">WhatsApp</button>
          <button class="btn btn-ghost btn-sm" onclick="prevContacto(${x.id}, prevPendRecargar)">Contacto</button>
          ${typeof abrirCrearCita === 'function' ? `<button class="btn btn-primary btn-sm" onclick="ir('agenda');abrirCrearCita('${x.fecha_confirmada}')">Agendar cita</button>` : ''}
        </div></td></tr>`).join('') : '<tr class="empty-row"><td colspan="8">No hay dosis con estos filtros</td></tr>';
    }, 250);
  };
  window.prevWhatsapp = function (i) {
    const x = _pendList[i]; if (!x) return;
    const t = tel(x.cliente_telefono); if (!t) { toast('El propietario no tiene teléfono registrado', 'rojo'); return; }
    const clinica = (getUser() || {}).nombre_clinica || 'la clínica veterinaria';
    const msg = `Hola ${x.cliente_nombre} 👋, le recordamos que *${x.paciente_nombre}* tiene programada su ${nombreTipo(x.tipo).toLowerCase()} (${x.descripcion}) para el ${fmtFecha(x.fecha_confirmada)} en ${clinica}. ¿Desea agendar su cita? 🐾`;
    window.open(`https://wa.me/${t}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  // ── Configuración (propietario) ─────────────────────────────
  window.prevConfigInit = async function (contId) {
    const box = $(contId); if (!box) return;
    const [c, pr] = await Promise.all([api('/api/prev/config', { headers: authHeaders() }), api('/api/prev/protocolos', { headers: authHeaders() })]);
    const prots = pr.ok ? pr.protocolos : [];
    box.innerHTML = `<div style="padding:18px 22px;">
      <div class="field" style="max-width:360px;"><label>Días de anticipación para alertas (ej. 7,3,1)</label>
        <div style="display:flex;gap:8px;"><input type="text" id="pcf_dias" value="${esc((c.dias_alerta || []).join(','))}"><button class="btn btn-primary btn-sm" onclick="prevCfgGuardar('${contId}')">Guardar</button></div></div>
      <h4 style="margin:16px 0 6px;">Protocolos e intervalos</h4>
      <p style="color:var(--ink-soft);font-size:13px;margin:0 0 8px;">Los intervalos los define y revisa tu equipo veterinario; el sistema no trae valores clínicos predeterminados.</p>
      <div class="form-row">
        <div class="field"><label>Tipo</label><select id="pcf_tipo"><option value="vacuna">Vacunación</option><option value="desparasitacion">Desparasitación</option></select></div>
        <div class="field"><label>Nombre</label><input type="text" id="pcf_nombre"></div>
        <div class="field"><label>Especie (vacío = todas)</label><input type="text" id="pcf_esp"></div>
        <div class="field"><label>Intervalo (días)</label><input type="number" id="pcf_int" min="1"></div></div>
      <button class="btn btn-primary btn-sm" onclick="prevProtCrear('${contId}')">+ Agregar protocolo</button>
      <div class="table-wrap" style="margin-top:12px;"><table><thead><tr><th>Tipo</th><th>Nombre</th><th>Especie</th><th>Intervalo</th><th>Estado</th><th></th></tr></thead><tbody>
        ${prots.length ? prots.map(x => `<tr><td>${nombreTipo(x.tipo)}</td><td>${esc(x.nombre)}</td><td>${esc(x.especie || 'Todas')}</td><td>${x.intervalo_dias} días</td>
          <td>${x.activo ? '<span class="badge b-primary">Activo</span>' : '<span class="badge b-grey">Inactivo</span>'}</td>
          <td><button class="btn btn-ghost btn-sm" onclick="prevProtToggle(${x.id},${x.activo ? 0 : 1},'${contId}')">${x.activo ? 'Desactivar' : 'Activar'}</button></td></tr>`).join('')
          : '<tr class="empty-row"><td colspan="6">Aún no hay protocolos</td></tr>'}</tbody></table></div></div>`;
  };
  window.prevCfgGuardar = async function (c) {
    const d = await post('/api/prev/config', { dias_alerta: $('pcf_dias').value }, 'PUT');
    toast(d.ok ? 'Configuración guardada' : (d.error || 'Error'), d.ok ? 'verde' : 'rojo'); if (d.ok) prevConfigInit(c);
  };
  window.prevProtCrear = async function (c) {
    const d = await post('/api/prev/protocolos', { tipo: $('pcf_tipo').value, nombre: $('pcf_nombre').value, especie: $('pcf_esp').value, intervalo_dias: $('pcf_int').value });
    toast(d.ok ? 'Protocolo agregado' : (d.error || 'Error'), d.ok ? 'verde' : 'rojo'); if (d.ok) prevConfigInit(c);
  };
  window.prevProtToggle = async function (id, activo, c) {
    const d = await post('/api/prev/protocolos/' + id, { activo }, 'PUT');
    if (d.ok) prevConfigInit(c); else toast(d.error || 'Error', 'rojo');
  };
})();