// ══════════════════════════════════════════════════════════════
// CONSENTIMIENTOS INFORMADOS — sección, generación, firma en pantalla, PDF (servidor) y biblioteca de plantillas
// Se instala solo: agrega la sección "Consentimientos" al menú y el botón a la ficha del paciente.
// ══════════════════════════════════════════════════════════════
(function () {
  const esc = vcEsc, $ = (id) => document.getElementById(id);
  const rol = () => (getUser() || {}).rol;
  const clin = () => ['propietario', 'veterinario'].includes(rol());
  const get = (p) => api(p, { headers: authHeaders() });
  const post = (p, b, m = 'POST') => api(p, { method: m, headers: authHeaders(), body: JSON.stringify(b) });
  const EST = { borrador: ['Borrador', 'b-grey'], pendiente: ['Pendiente de aceptación', 'b-accent'], firmado: ['Firmado / aceptado', 'b-primary'],
    rechazado: ['Rechazado', 'b-danger'], anulado: ['Anulado', 'b-danger'], reemplazado: ['Reemplazado', 'b-grey'] };
  const bd = (e) => { const x = EST[e] || [e, 'b-grey']; return `<span class="badge ${x[1]}">${x[0]}</span>`; };
  let S = { pid: null, hid: null, plantillas: [], doc: null, firmando: false };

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
    if ($('mCons')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div class="modal-overlay" id="mCons"><div class="modal" style="max-width:860px;"><button class="modal-close" onclick="cerrarModal('mCons')">✕</button><div id="cons_body"></div></div></div>
      <div class="modal-overlay" id="mConsDoc"><div class="modal" style="max-width:920px;"><button class="modal-close" onclick="cerrarModal('mConsDoc')">✕</button><div id="consdoc_body"></div></div></div>
      <div class="modal-overlay" id="mConsFirma"><div class="modal" style="max-width:560px;"><button class="modal-close" onclick="cerrarModal('mConsFirma')">✕</button><div id="consf_body"></div></div></div>
      <div class="modal-overlay" id="mConsTpl"><div class="modal" style="max-width:860px;"><button class="modal-close" onclick="cerrarModal('mConsTpl')">✕</button><div id="constpl_body"></div></div></div>`);
  }

  // ── Lista general (sección) ─────────────────────────────────
  async function listaInit() {
    modales();
    const box = $('consentimientos_cont');
    if (!$('cl_estado')) {
      box.innerHTML = `<div class="inv-toolbar">
        <input type="text" id="cl_q" placeholder="Buscar paciente, propietario o N.º..." oninput="CONS.lista()">
        <select id="cl_estado" onchange="CONS.lista()"><option value="">Todos los estados</option>${Object.entries(EST).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select>
        <button class="btn btn-ghost btn-sm" onclick="CONS.lista()">⟳</button></div>
        <div class="table-wrap"><table><thead><tr><th>N.º</th><th>Fecha</th><th>Paciente</th><th>Propietario</th><th>Documento</th><th>Estado</th><th></th></tr></thead>
        <tbody id="cl_tb"><tr class="empty-row"><td colspan="7">Cargando...</td></tr></tbody></table></div>`;
    }
    lista();
  }
  let _t = null;
  function lista() {
    clearTimeout(_t);
    _t = setTimeout(async () => {
      const d = await get('/api/consent/documentos?' + new URLSearchParams({ estado: $('cl_estado').value, q: $('cl_q').value.trim() }));
      const l = d.ok ? d.documentos : [];
      $('cl_tb').innerHTML = l.length ? l.map((x) => `<tr><td>${String(x.numero).padStart(5, '0')}</td><td>${esc(x.creado)}</td><td><b>${esc(x.paciente_nombre)}</b></td><td>${esc(x.cliente_nombre)}</td>
        <td>${esc(x.plantilla_nombre)}${x.procedimiento ? '<br><small>' + esc(x.procedimiento) + '</small>' : ''}</td><td>${bd(x.estado)}</td>
        <td><button class="btn btn-primary btn-sm" onclick="CONS.abrirDoc(${x.id})">Abrir</button></td></tr>`).join('')
        : '<tr class="empty-row"><td colspan="7">No hay documentos</td></tr>';
    }, 200);
  }

  // ── Documentos de un paciente ───────────────────────────────
  async function abrirPaciente(pid, opts) {
    modales(); S.pid = pid; S.hid = (opts && opts.historia_id) || null;
    const d = await get('/api/consent/paciente/' + pid);
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
    $('cons_body').innerHTML = `<h2>Documentos y consentimientos — ${esc(d.paciente.nombre)}</h2><p class="modal-sub">Propietario: ${esc(d.paciente.cliente_nombre)}${S.hid ? ' · Consulta #' + S.hid : ''}</p>
      ${clin() ? '<button class="btn btn-primary btn-sm" onclick="CONS.nuevo()">+ Generar documento</button>' : ''}<div id="cons_form"></div>
      <div class="table-wrap" style="margin-top:10px;"><table><thead><tr><th>N.º</th><th>Fecha</th><th>Documento</th><th>Estado</th><th></th></tr></thead><tbody>
      ${d.documentos.length ? d.documentos.map((x) => `<tr><td>${String(x.numero).padStart(5, '0')}</td><td>${esc(x.creado)}</td>
        <td>${esc(x.plantilla_nombre)} <small>(v${x.version})</small>${x.procedimiento ? '<br><small>' + esc(x.procedimiento) + '</small>' : ''}${x.reemplaza_a ? '<br><small>Reemplaza al documento #' + x.reemplaza_a + '</small>' : ''}</td>
        <td>${bd(x.estado)}</td><td><button class="btn btn-ghost btn-sm" onclick="CONS.abrirDoc(${x.id})">Abrir</button></td></tr>`).join('') : '<tr class="empty-row"><td colspan="5">Sin documentos</td></tr>'}</tbody></table></div>`;
    abrirModal('mCons');
  }

  async function nuevo() {

    const d = await get('/api/consent/plantillas?activa=1');
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
    S.plantillas = d.plantillas;
    if (!S.plantillas.length) { $('cons_form').innerHTML = '<p class="hp-vacio">No hay plantillas activas. El propietario debe activarlas en Configuración → Consentimientos.</p>'; return; }
    $('cons_form').innerHTML = `<div class="hp-form"><div class="hp-form-t">Nuevo documento</div>
      <div class="form-row"><div class="field"><label>Plantilla</label><select id="cn_pl" onchange="CONS.campos()">${S.plantillas.map((p) => `<option value="${p.id}">${esc(p.nombre)}</option>`).join('')}</select></div>
        <div class="field"><label>Procedimiento / tratamiento *</label><input id="cn_proc"></div></div>
      <div id="cn_campos"></div><button class="btn btn-primary" onclick="CONS.crear()">Crear borrador</button></div>`;
    campos();
  }
  function inputsCampos(campos, val, pref) {
    return campos.map((c) => c.tipo === 'check'
      ? `<label class="hc-check"><input type="checkbox" id="${pref}${c.key}" ${val && val[c.key] ? 'checked' : ''}> ${esc(c.label)}</label>`
      : `<div class="field"><label>${esc(c.label)}${c.requerido ? ' *' : ''}</label>${c.tipo === 'area' ? `<textarea id="${pref}${c.key}" rows="2">${esc((val && val[c.key]) || '')}</textarea>` : `<input id="${pref}${c.key}" value="${esc((val && val[c.key]) || '')}">`}</div>`).join('');
  }
  const leerCampos = (campos, pref) => Object.fromEntries(campos.map((c) => [c.key, c.tipo === 'check' ? $(pref + c.key).checked : $(pref + c.key).value]));
  function campos() {
    const p = S.plantillas.find((x) => x.id === +$('cn_pl').value);
    $('cn_campos').innerHTML = p ? inputsCampos(p.campos, null, 'cn_') : '';
  }
  async function crear() {
    const p = S.plantillas.find((x) => x.id === +$('cn_pl').value); if (!p) return;
    const d = await post('/api/consent/documentos', { paciente_id: S.pid, historia_id: S.hid, plantilla_id: p.id, procedimiento: $('cn_proc').value, campos: leerCampos(p.campos, 'cn_') });
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
    toast('Borrador creado', 'verde'); abrirDoc(d.id);
  }

  // ── Detalle del documento ───────────────────────────────────
  async function abrirDoc(id) {
    modales(); abrirModal('mConsDoc'); $('consdoc_body').textContent = 'Cargando...';
    const d = await get('/api/consent/documentos/' + id);
    if (!d.ok) { $('consdoc_body').textContent = d.error || 'Error'; return; }
    S.doc = d.documento; S.clinico = d.clinico; renderDoc();
  }
  function renderDoc() {
    const x = S.doc, cl = S.clinico, e = x.estado;
    let h = `<h2>${esc(x.titulo || x.plantilla_nombre)} <small>N.º ${String(x.numero).padStart(5, '0')}</small> ${bd(e)}</h2>
      <p class="modal-sub">${esc(x.paciente_nombre)} — Propietario: ${esc(x.cliente_nombre)} — Veterinario: ${esc(x.veterinario_nombre || '—')}${x.procedimiento ? ' — ' + esc(x.procedimiento) : ''}</p>`;
    if (!cl) {
      return ($('consdoc_body').innerHTML = h + `<p class="hp-vacio">Puedes consultar el estado del documento: <b>${EST[e][0]}</b>${x.firmado ? ' (' + esc(x.firmado) + ')' : ''}. El contenido clínico lo ve el personal médico.</p>`);
    }
    if (e === 'borrador') {
      h += `<div class="hp-form"><div class="hp-form-t">Completar campos del caso</div><div class="field"><label>Procedimiento *</label><input id="cd_proc" value="${esc(x.procedimiento)}"></div>
        ${inputsCampos(x.campos, x.valores, 'cd_')}<button class="btn btn-ghost btn-sm" onclick="CONS.guardarBorrador()">Guardar cambios y actualizar vista previa</button></div>`;
    }
    if (x.faltantes && x.faltantes.length && ['borrador'].includes(e)) h += `<div class="hx-stock low">Faltan campos obligatorios: ${esc(x.faltantes.join(', '))}</div>`;
    h += `<div class="hp-form-t" style="margin-top:12px;">Vista previa</div>
      <div style="border:1px solid var(--border);border-radius:10px;padding:14px 18px;max-height:340px;overflow:auto;background:#fff;font-size:13px;line-height:1.55;">
      ${esc(x.contenido_final || '').split('\n').map((l) => l.startsWith('## ') ? `<h4 style="margin:12px 0 4px;color:#0f6b4f;text-transform:uppercase;font-size:12px;">${l.slice(3)}</h4>` : `<div>${l || '&nbsp;'}</div>`).join('')}</div>`;
    if (x.firmante_nombre) h += `<div class="hp-bloque ${e === 'firmado' ? 'ok' : ''}"><div class="hp-bl-t">${e === 'rechazado' ? 'Rechazo registrado' : 'Aceptación registrada'}</div>
      <div class="hp-bl-x">${esc(x.firmante_nombre)} · ${esc(x.firmante_identificacion || '')} · ${esc(x.firmante_relacion || '')} · ${esc(x.fecha_firma || '')} · ${x.firma_tipo === 'dibujada' ? 'firma manuscrita digitalizada' : 'aceptación en sistema'}${x.rechazo_obs ? '<br>' + esc(x.rechazo_obs) : ''}${x.motivo_anulacion ? '<br>Anulado: ' + esc(x.motivo_anulacion) : ''}</div></div>`;
    h += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">';
    h += `<button class="btn btn-ghost btn-sm" onclick="CONS.pdf()">${['firmado', 'rechazado', 'anulado', 'reemplazado'].includes(e) ? 'Descargar PDF' : 'Vista previa PDF'}</button>`;
    if (e === 'borrador') h += '<button class="btn btn-primary btn-sm" onclick="CONS.presentar()">Presentar al propietario</button>';
    if (e === 'pendiente') h += '<button class="btn btn-primary btn-sm" onclick="CONS.firmar()">Aceptar / firmar</button><button class="btn btn-ghost btn-sm" onclick="CONS.rechazar()">Registrar rechazo</button>';
    if (['pendiente', 'firmado', 'rechazado', 'anulado'].includes(e)) h += '<button class="btn btn-ghost btn-sm" onclick="CONS.reemplazar()">Reemplazar (nueva versión)</button>';
    if (!['anulado', 'reemplazado'].includes(e)) h += '<button class="btn btn-danger btn-sm" onclick="CONS.anular()">Anular</button>';
    $('consdoc_body').innerHTML = h + '</div>';
  }
  async function refrescar() {
    await abrirDoc(S.doc.id);
    if ($('mCons').classList.contains('open') && S.pid) abrirPaciente(S.pid, { historia_id: S.hid });
    if ($('cl_tb')) lista();
  }
  async function guardarBorrador() {
    const d = await post('/api/consent/documentos/' + S.doc.id, { procedimiento: $('cd_proc').value, campos: leerCampos(S.doc.campos, 'cd_') }, 'PUT');
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
    toast('Borrador actualizado', 'verde'); refrescar();
  }
  async function simple(path, body, m, ok) {
    const d = await post(path, body, m);
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return d; }
    toast(ok, 'verde'); await refrescar(); return d;
  }
  const presentar = async () => { if (S.doc.estado === 'borrador') { await guardarSilencioso(); } simple(`/api/consent/documentos/${S.doc.id}/presentar`, {}, 'PUT', 'Documento presentado al propietario'); };
  async function guardarSilencioso() { if ($('cd_proc')) await post('/api/consent/documentos/' + S.doc.id, { procedimiento: $('cd_proc').value, campos: leerCampos(S.doc.campos, 'cd_') }, 'PUT'); }
  const anular = () => { const m = (prompt('Motivo de la anulación (obligatorio):') || '').trim(); if (m) simple(`/api/consent/documentos/${S.doc.id}/anular`, { motivo: m }, 'PUT', 'Documento anulado'); };
  const rechazar = () => {
    const m = prompt('Observaciones del propietario (motivo del rechazo):'); if (m === null) return;
    simple(`/api/consent/documentos/${S.doc.id}/rechazar`, { observaciones: m, nombre: S.doc.cliente_nombre, identificacion: S.doc.cliente_documento, relacion: 'Propietario' }, 'POST', 'Rechazo registrado');
  };
  async function reemplazar() {
    if (!confirm('Se creará un nuevo borrador con los mismos datos. El documento actual se marcará como reemplazado cuando el nuevo se firme. ¿Continuar?')) return;
    const d = await post(`/api/consent/documentos/${S.doc.id}/reemplazar`, {});
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
    toast('Nuevo borrador creado', 'verde'); abrirDoc(d.id);
  }

  // ── Firma en pantalla ───────────────────────────────────────
  function firmar() {
    modales(); const x = S.doc;
    $('consf_body').innerHTML = `<h2>Aceptación del documento</h2><p class="modal-sub">${esc(x.titulo || '')} — ${esc(x.paciente_nombre)}</p>
      <div class="field"><label>Nombre completo del firmante *</label><input id="cfm_nombre" value="${esc(x.cliente_nombre || '')}"></div>
      <div class="form-row"><div class="field"><label>Identificación *</label><input id="cfm_ident" value="${esc(x.cliente_documento || '')}"></div>
        <div class="field"><label>Relación con el paciente</label><select id="cfm_rel"><option>Propietario</option><option>Representante autorizado</option></select></div></div>
      <div class="field"><label>Firma (dibuja con el dedo o el mouse)</label>
        <canvas id="cfm_canvas" style="width:100%;height:180px;border:1px dashed #9fb3c8;border-radius:10px;background:#fff;touch-action:none;"></canvas></div>
      <div style="display:flex;gap:8px;margin-bottom:8px;"><button class="btn btn-ghost btn-sm" onclick="CONS.limpiarFirma()">Limpiar</button></div>
      <label class="hc-check"><input type="checkbox" id="cfm_ok"> Declaro haber leído el documento, recibí la explicación y lo acepto de forma libre y voluntaria.</label>
      <small style="color:var(--ink-soft);">Si no se dibuja firma, quedará registrada la aceptación con nombre, fecha y hora. No es firma electrónica certificada.</small>
      <button class="btn btn-primary btn-block" id="cfm_btn" style="margin-top:10px;" onclick="CONS.confirmarFirma()">Guardar aceptación</button>`;
    abrirModal('mConsFirma');
    const c = $('cfm_canvas'), ctx = c.getContext('2d');
    c.width = c.offsetWidth; c.height = 180; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.strokeStyle = '#111';
    S.firmaVacia = true; let dib = false;
    const pos = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.onpointerdown = (e) => { dib = true; c.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(...pos(e)); };
    c.onpointermove = (e) => { if (!dib) return; ctx.lineTo(...pos(e)); ctx.stroke(); S.firmaVacia = false; };
    c.onpointerup = c.onpointercancel = () => { dib = false; };
  }
  function limpiarFirma() { const c = $('cfm_canvas'); c.getContext('2d').clearRect(0, 0, c.width, c.height); S.firmaVacia = true; }
  async function confirmarFirma() {
    if (S.firmando) return;
    if (!$('cfm_ok').checked) { toast('Marca la declaración de aceptación', 'rojo'); return; }
    if (S.firmaVacia && !confirm('No dibujaste firma. ¿Registrar solo la aceptación con nombre, fecha y hora?')) return;
    S.firmando = true; const btn = $('cfm_btn'); btn.disabled = true;
    try {
      const d = await post(`/api/consent/documentos/${S.doc.id}/firmar`, { acepta: true, nombre: $('cfm_nombre').value, identificacion: $('cfm_ident').value,
        relacion: $('cfm_rel').value, firma_img: S.firmaVacia ? null : $('cfm_canvas').toDataURL('image/png') });
      if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
      toast('Documento firmado y guardado en PDF', 'verde'); cerrarModal('mConsFirma'); refrescar();
    } finally { S.firmando = false; btn.disabled = false; }
  }

  // ── Configuración: datos de clínica + biblioteca de plantillas (propietario) ──
  function configInstalar() {
    if ($('cons_cfg')) { configInit(); return; }
    const sec = $('sec-config'); if (!sec) return;
    sec.insertAdjacentHTML('beforeend', '<div class="card"><div class="card-header"><h3>Consentimientos informados</h3></div><div id="cons_cfg" style="padding:18px 22px;">Cargando...</div></div>');
    configInit();
  }
  async function configInit() {
    modales();
    const [c, p] = await Promise.all([get('/api/consent/clinica'), get('/api/consent/plantillas')]); const box = $('cons_cfg'); if (!box) return;
    if (!c.ok || !p.ok) { box.textContent = c.error || p.error || 'Error'; return; }
    S.biblio = p.plantillas; S.vars = p.variables;
    box.innerHTML = `<h4 style="margin:0 0 6px;">Datos de la clínica en los documentos</h4>
      <div class="form-row"><div class="field"><label>Dirección</label><input id="cc_dir" value="${esc(c.clinica.direccion || '')}"></div>
        <div class="field"><label>Teléfono</label><input id="cc_tel" value="${esc(c.clinica.telefono || '')}"></div>
        <div class="field"><label>Correo</label><input id="cc_mail" value="${esc(c.clinica.email || '')}"></div></div>
      <button class="btn btn-ghost btn-sm" onclick="CONS.guardarClinica()">Guardar datos</button>
      <h4 style="margin:16px 0 6px;">Biblioteca de plantillas</h4>
      <p style="color:var(--ink-soft);font-size:13px;margin:0 0 8px;">Los textos iniciales son una base: deben ser revisados por la clínica y su asesor legal antes de activarlos. Editar una plantilla crea una versión nueva; los documentos ya generados conservan la suya.</p>
      <button class="btn btn-primary btn-sm" onclick="CONS.semilla()">Cargar las 6 plantillas iniciales</button> <button class="btn btn-ghost btn-sm" onclick="CONS.editar(0)">+ Nueva plantilla</button>
      <div class="table-wrap" style="margin-top:8px;"><table><thead><tr><th>Plantilla</th><th>Versión</th><th>Estado</th><th></th></tr></thead><tbody>
      ${p.plantillas.map((x) => `<tr><td>${esc(x.nombre)}</td><td>v${x.version}</td><td>${x.activa ? '<span class="badge b-primary">Activa</span>' : '<span class="badge b-grey">Inactiva</span>'}</td>
        <td><div style="display:flex;gap:6px;"><button class="btn btn-ghost btn-sm" onclick="CONS.editar(${x.id})">Editar</button><button class="btn btn-ghost btn-sm" onclick="CONS.dup(${x.id})">Duplicar</button>
        <button class="btn btn-ghost btn-sm" onclick="CONS.activar(${x.id},${x.activa ? 0 : 1})">${x.activa ? 'Desactivar' : 'Aprobar y activar'}</button></div></td></tr>`).join('') || '<tr class="empty-row"><td colspan="4">Sin plantillas</td></tr>'}</tbody></table></div>`;
  }
  async function simpleCfg(path, body, m, ok) {
    const d = await post(path, body, m);
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return d; }
    if (ok) toast(ok, 'verde'); configInit(); return d;
  }
  const camposATexto = (cs) => cs.map((c) => `${c.key}|${c.label}|${c.tipo}${c.requerido ? '|*' : ''}`).join('\n');
  function textoACampos(t) {
    return t.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const [key, label, tipo, req] = l.split('|').map((s) => (s || '').trim()); return { key, label, tipo: tipo || 'texto', requerido: req === '*' }; });
  }
  function editar(id) {
    const p = id ? S.biblio.find((x) => x.id === id) : { id: 0, nombre: '', titulo: '', contenido: '', campos: [] };
    $('constpl_body').innerHTML = `<h2>${id ? 'Editar plantilla (se guardará como versión nueva)' : 'Nueva plantilla'}</h2>
      <div class="form-row"><div class="field"><label>Nombre en la biblioteca</label><input id="ct_nombre" value="${esc(p.nombre)}"></div>
        <div class="field"><label>Título del documento</label><input id="ct_titulo" value="${esc(p.titulo)}"></div></div>
      <div class="field"><label>Contenido — usa "## Título" para secciones y variables entre llaves dobles</label><textarea id="ct_cont" rows="14" style="font-family:monospace;font-size:12.5px;">${esc(p.contenido)}</textarea></div>
      <div style="margin-bottom:8px;"><small>Variables automáticas (clic para insertar):</small><div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;">
        ${S.vars.map((v) => `<button type="button" class="btn btn-ghost btn-sm" style="font-size:11px;padding:2px 6px;" onclick="CONS.ins('{{${v}}}')">${v}</button>`).join('')}</div></div>
      <div class="field"><label>Campos que completa el veterinario — una línea por campo: clave|Etiqueta|texto, area o check|* (obligatorio). Se usan en el contenido como {{c.clave}}</label>
        <textarea id="ct_campos" rows="7" style="font-family:monospace;font-size:12.5px;">${esc(camposATexto(p.campos))}</textarea></div>
      <button class="btn btn-primary btn-block" onclick="CONS.guardarTpl(${id})">Guardar</button>`;
    abrirModal('mConsTpl');
  }
  function ins(t) { const a = $('ct_cont'), s = a.selectionStart; a.value = a.value.slice(0, s) + t + a.value.slice(a.selectionEnd); a.focus(); a.selectionStart = a.selectionEnd = s + t.length; }
  async function guardarTpl(id) {
    const body = { nombre: $('ct_nombre').value, titulo: $('ct_titulo').value, contenido: $('ct_cont').value, campos: textoACampos($('ct_campos').value) };
    const d = id ? await post('/api/consent/plantillas/' + id, body, 'PUT') : await post('/api/consent/plantillas', body);
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
    toast(d.desconocidas && d.desconocidas.length ? 'Guardada. Variables desconocidas: ' + d.desconocidas.join(', ') : 'Plantilla guardada', d.desconocidas && d.desconocidas.length ? 'rojo' : 'verde');
    cerrarModal('mConsTpl'); configInit();
  }

  const CONS = window.CONS = {
    lista, abrirPaciente, nuevo, campos, crear, abrirDoc, guardarBorrador, presentar, anular, rechazar, reemplazar, firmar, limpiarFirma, confirmarFirma,
    pdf: () => abrirPdf(`/api/consent/documentos/${S.doc.id}/pdf`),
    guardarClinica: () => simpleCfg('/api/consent/clinica', { direccion: $('cc_dir').value, telefono: $('cc_tel').value, email: $('cc_mail').value }, 'PUT', 'Datos guardados'),
    semilla: () => simpleCfg('/api/consent/semilla', {}, 'POST', 'Plantillas iniciales cargadas (inactivas hasta que las apruebes)'),
    dup: (id) => simpleCfg(`/api/consent/plantillas/${id}/duplicar`, {}, 'POST', 'Plantilla duplicada'),
    activar: (id, a) => (!a || confirm('¿Confirmas que el texto fue revisado por la clínica y su asesor legal?')) && simpleCfg('/api/consent/plantillas/' + id, { activa: a }, 'PUT', a ? 'Plantilla activada' : 'Plantilla desactivada'),
    editar, ins, guardarTpl,
  };

  instalar('consentimientos', 'Consentimientos', '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M9 15l2 2 4-4"/>', listaInit);
  if (typeof window.abrirFichaPaciente === 'function') {
    const prev = window.abrirFichaPaciente;
    window.abrirFichaPaciente = async function (id) {
      await prev(id);
      let w = $('fp_lc');
      if (!w) { const c = $('fp_contenido'); if (!c) return; c.insertAdjacentHTML('afterend', '<div id="fp_lc" style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;"></div>'); w = $('fp_lc'); }
      w.querySelectorAll('.fp_cons').forEach((b) => b.remove());
      w.insertAdjacentHTML('beforeend', `<button class="btn btn-ghost btn-sm fp_cons" onclick="CONS.abrirPaciente(${id})">Documentos y consentimientos</button>`);
    };
  }
  window.consAbrirPaciente = abrirPaciente;
})();
