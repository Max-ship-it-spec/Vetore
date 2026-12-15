const user = requireRole('recepcion');
document.getElementById('logoBox').innerHTML = '<img src="Imagenes/Letra_logo.png" alt="VetWof" style="height:44px;width:auto;display:block;">';
const _svg = p => `<svg class="ico" viewBox="0 0 24 24">${p}</svg>`;
const ICON_PRINT = _svg('<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>');
const ICON_PAW   = _svg('<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/>');
const ICON_ALERT = _svg('<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>');

if (user) {
  document.getElementById('userName').textContent = user.nombre || 'Recepción';
  document.getElementById('avatarLetter').textContent = iniciales(user.nombre || 'R');
}

// ══════════════════════════════════════════════════════════════
// NAVEGACIÓN
// ══════════════════════════════════════════════════════════════
const titles = { inicio: 'Dashboard', atencion: 'Sala de espera', agenda: 'Agenda', clientes: 'Clientes', pacientes: 'Pacientes', ventas: 'Ventas / Cobros', inventario: 'Inventario', preventiva: 'Medicina preventiva' };
document.querySelectorAll('.nav-item').forEach(btn => btn.addEventListener('click', () => ir(btn.dataset.sec)));

function ir(sec) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.getElementById('sec-' + sec).classList.add('active');
  document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
  document.querySelector(`.nav-item[data-sec="${sec}"]`).classList.add('active');
  document.getElementById('pageTitle').textContent = titles[sec];
  document.getElementById('sidebar').classList.remove('open');

  if (sec === 'inicio') cargarInicio();
  if (sec === 'atencion') cargarAtenciones();
  if (sec === 'agenda') cargarCitas();
  if (sec === 'clientes') cargarClientes();
  if (sec === 'pacientes') cargarPacientes();
  if (sec === 'ventas') cargarVentas();
  if (sec === 'inventario') cargarInventario();
  if (sec === 'preventiva') prevPendientesInit('prev_pend');
}

// ══════════════════════════════════════════════════════════════
// VETERINARIOS (para asignar citas y atenciones)
// ══════════════════════════════════════════════════════════════
let _veterinarios = [];
async function asegurarVeterinariosCargados() {
  const d = await api('/api/veterinarios', { headers: authHeaders() });
  _veterinarios = d.ok ? d.veterinarios : [];
}
function poblarSelectVeterinarios(selectId, valorSel) {
  const sel = document.getElementById(selectId);
  sel.innerHTML = '<option value="">— Sin asignar —</option>' +
    _veterinarios.map(v => `<option value="${v.id}" ${String(v.id) === String(valorSel) ? 'selected' : ''}>${v.nombre}</option>`).join('');
}

// ══════════════════════════════════════════════════════════════
// DASHBOARD (inicio)
// ══════════════════════════════════════════════════════════════
async function cargarInicio() {
  const [citasD, atD, cajaD, pendD] = await Promise.all([
    api('/api/citas?hoy=1', { headers: authHeaders() }),
    api('/api/atenciones', { headers: authHeaders() }),
    api('/api/caja', { headers: authHeaders() }),
    api('/api/citas?pendientes=1', { headers: authHeaders() }),
  ]);
  const citasHoy = citasD.ok ? citasD.citas : [];
  const atenciones = atD.ok ? atD.atenciones : [];

  // Estados que cuentan como "en sala de espera" y "en consulta"
  const enEspera = atenciones.filter(a => ['llegada', 'triaje', 'espera', 'llamado'].includes(a.estado));
  const enCurso  = atenciones.filter(a => ['consulta', 'diagnostico', 'tratamiento'].includes(a.estado));

  document.getElementById('st-citasHoy').textContent = citasHoy.length;
  document.getElementById('st-pendientes').textContent = pendD.ok ? pendD.citas.length : 0;
  document.getElementById('st-llegadas').textContent = atenciones.length;
  document.getElementById('st-espera').textContent = enEspera.length;
  document.getElementById('st-curso').textContent = enCurso.length;
  document.getElementById('st-cobrosHoy').textContent = fmtMoney(cajaD.ok ? cajaD.total : 0);

  renderColaDashboard(enEspera);

  document.getElementById('inicioAgendaDia').innerHTML = citasHoy.length
    ? citasHoy.map(c => `
      <div class="inicio-list-item">
        <span class="inicio-hora">${c.hora ? c.hora.slice(0,5) : '—'}</span>
        <span style="flex:1;">${c.paciente_nombre || '—'} — ${c.motivo || 'Consulta'}</span>
        <span class="badge ${estadoBadge[c.estado] || 'b-grey'}">${(c.estado||'').replace('_',' ')}</span>
      </div>`).join('')
    : '<p style="color:var(--ink-soft);font-size:13px;">No hay citas para hoy.</p>';
}

// ══════════════════════════════════════════════════════════════
// CLIENTES
// ══════════════════════════════════════════════════════════════
let _clientes = [];
async function cargarClientes() {
  const d = await api('/api/clientes', { headers: authHeaders() });
  _clientes = d.ok ? d.clientes : [];
  document.getElementById('tbClientes').innerHTML = _clientes.length
    ? _clientes.map(c => `<tr>
        <td><strong>${c.nombre}</strong></td>
        <td>${c.telefono || '—'}</td>
        <td>${c.email || '—'}</td>
        <td>${c.documento || '—'}</td>
        <td>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-ghost btn-sm" onclick="abrirEditarCliente(${c.id})">Editar</button>
            <button class="btn btn-danger btn-sm" onclick="eliminarCliente(${c.id})">Eliminar</button>
          </div>
        </td>
      </tr>`).join('')
    : '<tr class="empty-row"><td colspan="5">Aún no hay clientes registrados</td></tr>';
}
function abrirCrearCliente() {
  document.getElementById('mClienteTitulo').textContent = 'Nuevo cliente';
  document.getElementById('cl_id').value = '';
  ['cl_nombre', 'cl_telefono', 'cl_email', 'cl_documento', 'cl_direccion'].forEach(id => document.getElementById(id).value = '');
  abrirModal('mCliente');
}
function abrirEditarCliente(id) {
  const c = _clientes.find(x => x.id === id); if (!c) return;
  document.getElementById('mClienteTitulo').textContent = 'Editar cliente';
  document.getElementById('cl_id').value = c.id;
  document.getElementById('cl_nombre').value = c.nombre || '';
  document.getElementById('cl_telefono').value = c.telefono || '';
  document.getElementById('cl_email').value = c.email || '';
  document.getElementById('cl_documento').value = c.documento || '';
  document.getElementById('cl_direccion').value = c.direccion || '';
  abrirModal('mCliente');
}
async function guardarCliente() {
  const id = document.getElementById('cl_id').value;
  const body = {
    nombre: document.getElementById('cl_nombre').value.trim(),
    telefono: document.getElementById('cl_telefono').value.trim(),
    email: document.getElementById('cl_email').value.trim(),
    documento: document.getElementById('cl_documento').value.trim(),
    direccion: document.getElementById('cl_direccion').value.trim(),
  };
  if (!body.nombre) { toast('El nombre es obligatorio', 'rojo'); return; }
  const d = await api(id ? `/api/clientes/${id}` : '/api/clientes', {
    method: id ? 'PUT' : 'POST', headers: authHeaders(), body: JSON.stringify(body)
  });
  if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
  toast('Cliente guardado', 'verde');
  cerrarModal('mCliente');
  cargarClientes();
}
async function eliminarCliente(id) {
  if (!confirm('¿Eliminar este cliente? También se eliminarán sus mascotas.')) return;
  const d = await api(`/api/clientes/${id}`, { method: 'DELETE', headers: authHeaders() });
  if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
  toast('Cliente eliminado', 'verde');
  cargarClientes();
}
async function asegurarClientesCargados() {
  if (!_clientes.length) {
    const d = await api('/api/clientes', { headers: authHeaders() });
    _clientes = d.ok ? d.clientes : [];
  }
}
function poblarSelectClientes(selectId, valorSel) {
  const sel = document.getElementById(selectId);
  sel.innerHTML = '<option value="">— Selecciona un cliente —</option>' +
    _clientes.map(c => `<option value="${c.id}" ${String(c.id) === String(valorSel) ? 'selected' : ''}>${c.nombre}</option>`).join('');
}

// ══════════════════════════════════════════════════════════════
// PACIENTES
// ══════════════════════════════════════════════════════════════
let _pacientes = [];
async function cargarPacientes() {
  const d = await api('/api/pacientes', { headers: authHeaders() });
  _pacientes = d.ok ? d.pacientes : [];
  document.getElementById('tbPacientes').innerHTML = _pacientes.length
    ? _pacientes.map(p => `<tr>
        <td>
          ${p.foto_url ? `<img src="${p.foto_url}" class="avatar-mini">` : `<span class="avatar-mini-placeholder">${ICON_PAW}</span>`}
          <a href="#" onclick="abrirFichaPaciente(${p.id});return false;" style="color:var(--primary-dark);font-weight:700;text-decoration:none;">${p.nombre}</a>
        </td>
        <td>${p.cliente_nombre}</td>
        <td>${p.especie || '—'} ${p.raza ? '· ' + p.raza : ''}</td>
        <td>${p.peso ? p.peso + ' kg' : '—'}</td>
        <td>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-ghost btn-sm" onclick="abrirEditarPaciente(${p.id})">Editar</button>
            <button class="btn btn-danger btn-sm" onclick="eliminarPaciente(${p.id})">Eliminar</button>
          </div>
        </td>
      </tr>`).join('')
    : '<tr class="empty-row"><td colspan="5">Aún no hay pacientes registrados</td></tr>';
}
async function asegurarPacientesCargados() {
  if (!_pacientes.length) {
    const d = await api('/api/pacientes', { headers: authHeaders() });
    _pacientes = d.ok ? d.pacientes : [];
  }
}
async function abrirCrearPaciente() {
  await asegurarClientesCargados();
  poblarSelectClientes('pa_cliente_id');
  document.getElementById('mPacienteTitulo').textContent = 'Nueva mascota';
  document.getElementById('pa_id').value = '';
  ['pa_nombre', 'pa_especie', 'pa_raza', 'pa_fnac', 'pa_peso', 'pa_color', 'pa_microchip', 'pa_alergias', 'pa_observaciones'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('pa_sexo').value = '';
  document.getElementById('pa_foto_preview_box').innerHTML = `<div class="pac-foto-placeholder">${ICON_PAW}</div>`;
  _pacienteFotoFile = null;
  abrirModal('mPaciente');
}
async function abrirEditarPaciente(id) {
  const p = _pacientes.find(x => x.id === id); if (!p) return;
  await asegurarClientesCargados();
  poblarSelectClientes('pa_cliente_id', p.cliente_id);
  document.getElementById('mPacienteTitulo').textContent = 'Editar mascota';
  document.getElementById('pa_id').value = p.id;
  document.getElementById('pa_nombre').value = p.nombre || '';
  document.getElementById('pa_especie').value = p.especie || '';
  document.getElementById('pa_raza').value = p.raza || '';
  document.getElementById('pa_sexo').value = p.sexo || '';
  document.getElementById('pa_fnac').value = p.fecha_nacimiento ? String(p.fecha_nacimiento).slice(0, 10) : '';
  document.getElementById('pa_peso').value = p.peso || '';
  document.getElementById('pa_color').value = p.color || '';
  document.getElementById('pa_microchip').value = p.microchip || '';
  document.getElementById('pa_alergias').value = p.alergias || '';
  document.getElementById('pa_observaciones').value = p.observaciones || '';
  document.getElementById('pa_foto_preview_box').innerHTML = p.foto_url
    ? `<img src="${p.foto_url}" class="pac-foto-preview">`
    : `<div class="pac-foto-placeholder">${ICON_PAW}</div>`;
  _pacienteFotoFile = null;
  abrirModal('mPaciente');
}
async function guardarPaciente() {
  const id = document.getElementById('pa_id').value;
  const cliente_id = document.getElementById('pa_cliente_id').value;
  const body = {
    cliente_id,
    nombre: document.getElementById('pa_nombre').value.trim(),
    especie: document.getElementById('pa_especie').value.trim(),
    raza: document.getElementById('pa_raza').value.trim(),
    sexo: document.getElementById('pa_sexo').value,
    fecha_nacimiento: document.getElementById('pa_fnac').value || null,
    peso: document.getElementById('pa_peso').value || null,
    color: document.getElementById('pa_color').value.trim(),
    microchip: document.getElementById('pa_microchip').value.trim(),
    alergias: document.getElementById('pa_alergias').value.trim(),
    observaciones: document.getElementById('pa_observaciones').value.trim(),
  };
  if (!id && !cliente_id) { toast('Selecciona el propietario', 'rojo'); return; }
  if (!body.nombre) { toast('El nombre de la mascota es obligatorio', 'rojo'); return; }
  const d = await api(id ? `/api/pacientes/${id}` : '/api/pacientes', {
    method: id ? 'PUT' : 'POST', headers: authHeaders(), body: JSON.stringify(body)
  });
  if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
  const fotoOk = await subirFotoPacienteSiHay(id || d.id);
  cerrarModal('mPaciente');
  cargarPacientes();
  if (fotoOk === false) return;
  toast('Mascota guardada', 'verde');
}
async function eliminarPaciente(id) {
  if (!confirm('¿Eliminar esta mascota?')) return;
  const d = await api(`/api/pacientes/${id}`, { method: 'DELETE', headers: authHeaders() });
  if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
  toast('Mascota eliminada', 'verde');
  cargarPacientes();
}

// ══════════════════════════════════════════════════════════════
// FOTO DE MASCOTA
// ══════════════════════════════════════════════════════════════
let _pacienteFotoFile = null;
function previsualizarFotoPaciente(e) {
  const file = e.target.files[0];
  if (!file) return;
  _pacienteFotoFile = file;
  const reader = new FileReader();
  reader.onload = ev => {
    document.getElementById('pa_foto_preview_box').innerHTML = `<img src="${ev.target.result}" class="pac-foto-preview">`;
  };
  reader.readAsDataURL(file);
}
async function subirFotoPacienteSiHay(pacienteId) {
  if (!_pacienteFotoFile) return true;
  const fd = new FormData();
  fd.append('foto', _pacienteFotoFile);
  try {
    const res = await fetch(API + `/api/pacientes/${pacienteId}/foto`, {
      method: 'POST', headers: { 'Authorization': 'Bearer ' + getToken() }, body: fd
    });
    const data = await res.json();
    _pacienteFotoFile = null;
    if (!data.ok) { toast('Error subiendo foto: ' + (data.error || 'desconocido'), 'rojo'); return false; }
    return true;
  } catch (e) {
    toast('Error de red subiendo la foto', 'rojo');
    _pacienteFotoFile = null;
    return false;
  }
}

// ══════════════════════════════════════════════════════════════
// AGENDA
// ══════════════════════════════════════════════════════════════
let _citas = [];
const estadoBadge = { pendiente: 'b-grey', confirmada: 'b-primary', en_espera: 'b-accent', atendiendo: 'b-accent', atendida: 'b-primary', cancelada: 'b-danger', no_asistio: 'b-danger' };
function telefonoWhatsApp(raw) {
  let n = String(raw || '').replace(/\D/g, '');
  if (!n) return '';
  if (n.startsWith('593')) return n;
  if (n.startsWith('0')) n = n.slice(1);
  return '593' + n;
}
function whatsappCita(id) {
  const c = _citas.find(x => x.id === id); if (!c) return;
  const tel = telefonoWhatsApp(c.cliente_telefono);
  if (!tel) { toast('Este cliente no tiene teléfono registrado', 'rojo'); return; }
  const clinica = (user && user.nombre_clinica) || 'la clínica veterinaria';
  const m = c.paciente_nombre || 'su mascota', f = fmtFecha(c.fecha), h = c.hora ? c.hora.slice(0, 5) : '';
  const cuando = h ? `el ${f} a las ${h}` : `el ${f}`;
  const msg = {
    pendiente: `Hola ${c.cliente_nombre || ''} 👋, le recordamos la cita de *${m}* ${cuando} en ${clinica}. ¿Nos confirma su asistencia? 🐾`,
    confirmada: `Hola ${c.cliente_nombre || ''} 👋, su cita para *${m}* está confirmada ${cuando} en ${clinica}. ¡Los esperamos! 🐾`,
    cancelada: `Hola ${c.cliente_nombre || ''}, la cita de *${m}* (${cuando}) fue cancelada. Si desea reagendar, escríbanos. 🐾`,
    no_asistio: `Hola ${c.cliente_nombre || ''}, notamos que no pudo asistir a la cita de *${m}* (${cuando}). ¿Desea reagendarla? 🐾`,
  }[c.estado] || `Hola ${c.cliente_nombre || ''}, le escribimos de ${clinica} sobre la cita de *${m}* ${cuando}. 🐾`;
  window.open(`https://wa.me/${tel}?text=${encodeURIComponent(msg)}`, '_blank');
}
async function cargarCitas() {
  await asegurarVeterinariosCargados();
  const d = await api('/api/citas', { headers: authHeaders() });
  _citas = d.ok ? d.citas : [];
  document.getElementById('tbCitas').innerHTML = _citas.length
    ? _citas.map(c => `<tr>
        <td>${fmtFecha(c.fecha)}</td><td>${c.hora ? c.hora.slice(0, 5) : '—'}</td>
        <td>${c.cliente_nombre || '—'}</td><td>${c.paciente_nombre || '—'}</td>
        <td>${c.veterinario_nombre || '—'}</td><td>${c.motivo || '—'}</td>
        <td><select onchange="cambiarEstadoCita(${c.id}, this.value)" style="padding:4px 8px;border-radius:6px;border:1px solid var(--border);font-size:12px;">
          ${['pendiente', 'confirmada', 'en_espera', 'atendiendo', 'atendida', 'no_asistio', 'cancelada'].map(e => `<option value="${e}" ${e === c.estado ? 'selected' : ''}>${e.replace('_', ' ')}</option>`).join('')}
        </select></td>
        <td><button class="btn btn-ghost btn-sm" onclick="whatsappCita(${c.id})" style="color:#25D366;font-weight:700;">WhatsApp</button></td>
      </tr>`).join('')
    : '<tr class="empty-row"><td colspan="8">No hay citas agendadas</td></tr>';
}
async function poblarPacientesDeCliente(selectId, clienteId) {
  await Promise.all([asegurarClientesCargados(), asegurarPacientesCargados()]);
  const sel = document.getElementById(selectId);
  const lista = clienteId ? _pacientes.filter(p => String(p.cliente_id) === String(clienteId)) : [];
  sel.innerHTML = '<option value="">— Sin mascota —</option>' +
    lista.map(p => `<option value="${p.id}">${p.nombre}</option>`).join('');
}
async function abrirCrearCita() {
  await Promise.all([asegurarClientesCargados(), asegurarVeterinariosCargados()]);
  poblarSelectClientes('ci_cliente_id');
  poblarSelectVeterinarios('ci_veterinario_id');
  document.getElementById('ci_paciente_id').innerHTML = '<option value="">— Selecciona un cliente primero —</option>';
  ['ci_fecha', 'ci_hora', 'ci_motivo', 'ci_notas'].forEach(id => document.getElementById(id).value = '');
  abrirModal('mCita');
}
async function guardarCita() {
  const body = {
    cliente_id: document.getElementById('ci_cliente_id').value || null,
    paciente_id: document.getElementById('ci_paciente_id').value || null,
    veterinario_id: document.getElementById('ci_veterinario_id').value || null,
    fecha: document.getElementById('ci_fecha').value,
    hora: document.getElementById('ci_hora').value || null,
    motivo: document.getElementById('ci_motivo').value.trim(),
    notas: document.getElementById('ci_notas').value.trim(),
  };
  if (!body.fecha) { toast('La fecha es obligatoria', 'rojo'); return; }
  const d = await api('/api/citas', { method: 'POST', headers: authHeaders(), body: JSON.stringify(body) });
  if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
  toast('Cita agendada', 'verde');
  cerrarModal('mCita');
  cargarCitas();
}
async function cambiarEstadoCita(id, estado) {
  const d = await api(`/api/citas/${id}`, { method: 'PUT', headers: authHeaders(), body: JSON.stringify({ estado }) });
  if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
  toast('Estado actualizado', 'verde');
  cargarCitas();
}
async function eliminarCita(id) {
  if (!confirm('¿Eliminar esta cita?')) return;
  const d = await api(`/api/citas/${id}`, { method: 'DELETE', headers: authHeaders() });
  if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
  toast('Cita eliminada', 'verde');
  cargarCitas();
}

// ══════════════════════════════════════════════════════════════
// VENTAS / COBROS
// ══════════════════════════════════════════════════════════════
let _rvFiltro = 'todas';
let _ventas = [];
let _itemsVenta = [];
let _productos = [];

async function abrirCrearVenta() {
  await Promise.all([asegurarClientesCargados(), cargarProductosParaVenta()]);
  poblarSelectClientes('ve_cliente_id');
  document.getElementById('ve_paciente_id').innerHTML = '<option value="">—</option>';
  document.getElementById('ve_descuento').value = 0;
  document.getElementById('ve_estado_pago').value = 'pagado';
  document.getElementById('ve_abono').value = '';
  document.getElementById('ve_abono_w').style.display = 'none';
  document.getElementById('ve_item_nombre').value = '';
  document.getElementById('ve_item_precio').value = '';
  _itemsVenta = [];
  renderItemsVenta();
  abrirModal('mVenta');
}
async function cargarProductosParaVenta() {
  const d = await api('/api/productos', { headers: authHeaders() });
  _productos = d.ok ? d.productos : [];
  const sel = document.getElementById('ve_producto_select');
  sel.innerHTML = _productos.map(p => `<option value="${p.id}">${vcEsc(p.nombre)} — ${fmtMoney(p.precio_venta)} (stock: ${p.stock})</option>`).join('')
    || '<option value="">Sin productos en inventario</option>';
}
function agregarItemDesdeInventario() {
  const p = _productos.find(x => String(x.id) === String(document.getElementById('ve_producto_select').value));
  if (!p) { toast('No hay productos en inventario'); return; }
  const ya = _itemsVenta.find(i => i.producto_id === p.id);
  if (ya) ya.cantidad++; else _itemsVenta.push({ producto_id: p.id, nombre: p.nombre, precio: Number(p.precio_venta), cantidad: 1 });
  renderItemsVenta();
}
function agregarItemLibre() {
  const nombre = document.getElementById('ve_item_nombre').value.trim();
  const precio = Number(document.getElementById('ve_item_precio').value || 0);
  if (!nombre || !precio) { toast('Escribe un nombre y un precio válido', 'rojo'); return; }
  _itemsVenta.push({ nombre, precio, cantidad: 1 });
  document.getElementById('ve_item_nombre').value = '';
  document.getElementById('ve_item_precio').value = '';
  renderItemsVenta();
}
function cambiarCantidadItem(i, delta) { _itemsVenta[i].cantidad = Math.max(1, (_itemsVenta[i].cantidad || 1) + delta); renderItemsVenta(); }
function quitarItemVenta(i) { _itemsVenta.splice(i, 1); renderItemsVenta(); }
function renderItemsVenta() {
  document.getElementById('ve_items_list').innerHTML = _itemsVenta.length
    ? _itemsVenta.map((it, i) => `
      <div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border);font-size:13.5px;">
        <div style="flex:1;">${vcEsc(it.nombre)}</div>
        <div style="display:flex;align-items:center;gap:6px;">
          <button type="button" class="btn btn-ghost btn-sm" onclick="cambiarCantidadItem(${i},-1)">−</button>
          <span>${it.cantidad}</span>
          <button type="button" class="btn btn-ghost btn-sm" onclick="cambiarCantidadItem(${i},1)">+</button>
        </div>
        <div style="width:70px;text-align:right;font-weight:700;">${fmtMoney(it.precio * it.cantidad)}</div>
        <button type="button" class="btn btn-danger btn-sm" onclick="quitarItemVenta(${i})">✕</button>
      </div>`).join('')
    : '<p style="color:var(--ink-soft);font-size:13px;">Aún no has agregado productos o servicios</p>';
  const subtotal = _itemsVenta.reduce((a, it) => a + it.precio * it.cantidad, 0);
  const descuento = Number(document.getElementById('ve_descuento').value || 0);
  document.getElementById('ve_total_txt').textContent = fmtMoney(Math.max(subtotal - descuento, 0));
}

// ── Inventario (solo consulta) ──
const estStock = p => Number(p.stock) <= 0 ? 'agotado' : Number(p.stock) <= Number(p.stock_minimo) ? 'bajo' : 'ok';
async function cargarInventario() {
  const d = await api('/api/productos', { headers: authHeaders() });
  _productos = d.ok ? d.productos : [];
  renderInventario();
}
const codigoSis = p => 'P' + String(p.id).padStart(5, '0');
const thumb = (url, size) => url && url.includes('/upload/')
  ? url.replace('/upload/', `/upload/w_${size},h_${size},c_fill,q_auto,f_auto/`) : url;
const ICON_BOX = _svg('<path d="M21 8 12 3 3 8v8l9 5 9-5Z"/><path d="m3 8 9 5 9-5M12 13v8"/>');

function renderInventario() {
  const q = document.getElementById('inv_buscar').value.trim().toLowerCase();
  const fs = document.getElementById('inv_f_stock').value;
  const lista = _productos.filter(p =>
    (!q || [p.nombre, p.marca, p.proveedor, p.codigo_barras].some(x => String(x || '').toLowerCase().includes(q))) &&
    (!fs || estStock(p) === fs));

  document.getElementById('tbProductos').innerHTML = lista.length ? lista.map(p => {
    const e = estStock(p);
    const estado = !p.activo ? '<span class="badge b-grey">Inactivo</span>'
      : e === 'agotado' ? '<span class="badge b-danger">Agotado</span>'
      : e === 'bajo' ? '<span class="badge b-accent">Stock bajo</span>'
      : '<span class="badge b-primary">Disponible</span>';
    return `<tr>
      <td>${codigoSis(p)}</td>
      <td><div class="prod-cell">
        ${p.foto_url
          ? `<a href="${p.foto_url}" target="_blank" title="Ver foto completa"><img src="${thumb(p.foto_url, 104)}" class="prod-foto" loading="lazy"></a>`
          : `<span class="prod-foto-ph">${ICON_BOX}</span>`}
        <span class="prod-nombre">${vcEsc(p.nombre)}</span>
      </div></td>
      <td>${vcEsc(p.marca) || '—'}</td>
      <td>${vcEsc(p.proveedor) || '—'}</td>
      <td>${vcEsc(p.linea) || '—'}</td>
      <td>${fmtMoney(p.precio_venta)}</td>
      <td><span class="badge ${e === 'ok' ? 'b-primary' : e === 'bajo' ? 'b-accent' : 'b-danger'}">${p.stock}</span></td>
      <td>${estado}</td>
    </tr>`;
  }).join('') : '<tr class="empty-row"><td colspan="8">Sin productos</td></tr>';
}

const RV_PEND = v => ['pendiente', 'parcial'].includes(v.estado_pago);
const RV_FILTROS = {
  todas: () => true,
  consulta: v => v.tipo === 'consulta',
  individual: v => v.tipo === 'individual',
  pendientes: RV_PEND,
  cobrar_consulta: v => v.tipo === 'consulta' && RV_PEND(v),
};
const estadoVentaBadge = { pagado: 'b-primary', parcial: 'b-accent', pendiente: 'b-accent', anulado: 'b-danger', reembolsado: 'b-danger', borrador: 'b-grey' };
const numVenta = v => v.numero ? 'V-' + String(v.numero).padStart(4, '0') : '#' + v.id;

async function cargarVentas() {
  const d = await api('/api/ventas', { headers: authHeaders() });
  _ventas = d.ok ? d.ventas : [];
  renderVentas();
}
function rvFiltro(f) {
  _rvFiltro = f;
  ['todas', 'consulta', 'individual', 'pendientes'].forEach(x => {
    const b = document.getElementById('rv_f_' + x);
    if (b) b.className = 'ficha-tab-btn' + (x === f ? ' active' : '');
  });
  renderVentas();
}
function renderVentas() {
  const pend = _ventas.filter(RV_PEND).length;
  document.getElementById('rv_f_pendientes').textContent = 'Pendientes de cobro' + (pend ? ` (${pend})` : '');
  document.getElementById('rv_badge_cons').textContent = `${_ventas.filter(RV_FILTROS.cobrar_consulta).length} por cobrar`;
  const lista = _ventas.filter(RV_FILTROS[_rvFiltro] || RV_FILTROS.todas);
  document.getElementById('tbVentas').innerHTML = lista.length ? lista.map(v => {
    const saldo = Math.max(0, Number(v.total) - Number(v.pagado || 0));
    const cerrada = ['anulado', 'reembolsado'].includes(v.estado_pago);
    return `<tr>
      <td>${numVenta(v)}</td><td>${fmtFecha(v.created_at)}</td>
      <td><span class="badge ${v.tipo === 'consulta' ? 'b-primary' : 'b-grey'}">${v.tipo === 'consulta' ? 'Consulta' : 'Individual'}</span></td>
      <td>${vcEsc(v.cliente_nombre) || '—'}</td><td>${vcEsc(v.paciente_nombre) || '—'}</td>
      <td><strong>${fmtMoney(v.total)}</strong></td><td>${fmtMoney(v.pagado)}</td>
      <td>${cerrada ? '—' : fmtMoney(saldo)}</td>
      <td><span class="badge ${estadoVentaBadge[v.estado_pago] || 'b-grey'}">${v.estado_pago}</span></td>
      <td><div style="display:flex;gap:6px;">
        <button class="btn btn-ghost btn-sm" onclick="verComprobante(${v.id})">Ver</button>
        <button class="btn btn-ghost btn-sm" title="Imprimir" onclick="vcImprimirVenta(_ventas.find(x=>x.id===${v.id}))">${ICON_PRINT}</button>
        ${RV_PEND(v) ? `<button class="btn btn-primary btn-sm" onclick="abrirPago(${v.id})">Cobrar</button>` : ''}
        ${!cerrada && Number(v.pagado) === 0 ? `<button class="btn btn-danger btn-sm" onclick="anularVenta(${v.id})">Anular</button>` : ''}
      </div></td></tr>`;
  }).join('') : '<tr class="empty-row"><td colspan="10">Sin ventas en esta vista</td></tr>';
}
async function anularVenta(id) {
  const motivo = (prompt('Motivo de la anulación (obligatorio):') || '').trim();
  if (!motivo) return;
  const d = await api(`/api/ventas/${id}/anular`, { method: 'PUT', headers: authHeaders(), body: JSON.stringify({ motivo }) });
  if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
  toast('Venta anulada y stock devuelto', 'verde');
  cargarVentas();
}
// ── Cobro / abono ──
function abrirPago(id) {
  const v = _ventas.find(x => x.id === id); if (!v) return;
  const saldo = Math.max(0, Number(v.total) - Number(v.pagado || 0));
  document.getElementById('pg_id').value = id;
  document.getElementById('pg_sub').textContent = `${numVenta(v)} · ${v.cliente_nombre || 'Sin cliente'}${v.paciente_nombre ? ' · ' + v.paciente_nombre : ''}`;
  document.getElementById('pg_saldo').textContent = fmtMoney(saldo);
  document.getElementById('pg_monto').value = saldo.toFixed(2);
  document.getElementById('pg_metodo').value = 'efectivo';
  ['pg_recibido', 'pg_ref', 'pg_comp'].forEach(i => document.getElementById(i).value = '');
  pgMetodo();
  abrirModal('mPago');
}
function pgMetodo() {
  const m = document.getElementById('pg_metodo').value;
  document.getElementById('pg_ef_w').style.display = m === 'efectivo' ? '' : 'none';
  document.getElementById('pg_tr_w').style.display = m === 'transferencia' ? '' : 'none';
  document.getElementById('pg_tj_w').style.display = m === 'tarjeta' ? '' : 'none';
  pgCambio();
}
function pgCambio() {
  const monto = Number(document.getElementById('pg_monto').value) || 0, r = Number(document.getElementById('pg_recibido').value) || 0;
  const c = document.getElementById('pg_cambio');
  c.style.color = r < monto ? '#c0392b' : '#0b6b3f';
  c.textContent = r ? (r >= monto ? 'Cambio: ' + fmtMoney(r - monto) : 'Falta: ' + fmtMoney(monto - r)) : '';
}
let _pagando = false;
async function pgConfirmar() {
  if (_pagando) return;
  const id = document.getElementById('pg_id').value;
  const metodo = document.getElementById('pg_metodo').value;
  const monto = Number(document.getElementById('pg_monto').value) || 0;
  const recibido = document.getElementById('pg_recibido').value;
  const ref = document.getElementById('pg_ref').value.trim();
  const file = document.getElementById('pg_comp').files[0] || null;
  if (monto <= 0) { toast('Ingresa un monto válido', 'rojo'); return; }
  if (metodo === 'efectivo' && recibido && Number(recibido) < monto) { toast('El dinero recibido es menor al monto', 'rojo'); return; }
  if (metodo === 'transferencia' && !ref && !file) { toast('Ingresa la referencia o adjunta el comprobante', 'rojo'); return; }
  _pagando = true;
  const btn = document.getElementById('pg_btn'); btn.disabled = true; btn.textContent = 'Guardando...';
  try {
    const d = await api(`/api/ventas/${id}/pagos`, { method: 'POST', headers: authHeaders(), body: JSON.stringify({
      monto, metodo, referencia: ref, con_comprobante: !!file, recibido: recibido || null,
      tipo_tarjeta: metodo === 'tarjeta' ? document.getElementById('pg_tj').value : '' }) });
    if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
    if (file) {
      const fd = new FormData(); fd.append('comprobante', file);
      await fetch(API + `/api/ventas/${id}/comprobante`, { method: 'POST', headers: { 'Authorization': 'Bearer ' + getToken() }, body: fd });
    }
    toast(d.estado === 'pagado' ? 'Venta pagada' : `Abono registrado. Saldo: ${fmtMoney(d.saldo)}`, 'verde');
    cerrarModal('mPago');
    await cargarVentas();
    if (d.estado === 'pagado' && confirm('¿Imprimir comprobante?')) vcImprimirVenta(_ventas.find(x => String(x.id) === String(id)));
  } finally { _pagando = false; btn.disabled = false; btn.textContent = 'Confirmar pago'; }
}


async function guardarVenta() {
  if (!_itemsVenta.length) { toast('Agrega al menos un producto o servicio', 'rojo'); return; }

  const ep = document.getElementById('ve_estado_pago').value;
  const abono = ep === 'parcial' ? Number(document.getElementById('ve_abono').value) || 0 : 0;
  if (ep === 'parcial' && abono <= 0) { toast('Ingresa el abono recibido', 'rojo'); return; }

  const body = {
    cliente_id: document.getElementById('ve_cliente_id').value || null,
    paciente_id: document.getElementById('ve_paciente_id').value || null,
    items: _itemsVenta,
    descuento: document.getElementById('ve_descuento').value || 0,
    metodo_pago: document.getElementById('ve_metodo').value,
    estado_pago: ep === 'parcial' ? 'pendiente' : ep,
    abono,
  };
  const d = await api('/api/ventas', { method: 'POST', headers: authHeaders(), body: JSON.stringify(body) });
  if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
  toast(`Venta registrada por ${fmtMoney(d.total)}`, 'verde');
  cerrarModal('mVenta');
  cargarVentas();
}

function verComprobante(id) {
  const v = _ventas.find(x => x.id === id); if (!v) return;
  let items = []; try { items = typeof v.items_json === 'string' ? JSON.parse(v.items_json) : (v.items_json || []); } catch (e) {}
  const saldo = Math.max(0, Number(v.total) - Number(v.pagado || 0));
  const fila = (l, x, b) => `<div style="display:flex;justify-content:space-between;font-size:13.5px;${b ? 'font-weight:800;font-size:16px;margin-top:6px;' : ''}"><span>${l}</span><span>${x}</span></div>`;
  document.getElementById('cp_contenido').innerHTML = `
    <p class="modal-sub">${numVenta(v)} · ${fmtFecha(v.created_at)} — ${vcEsc(v.cliente_nombre || 'Sin cliente')}${v.paciente_nombre ? ' · ' + vcEsc(v.paciente_nombre) : ''}</p>
    <div style="margin:14px 0;">${items.map(it => `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:13.5px;">
      <span>${vcEsc(it.nombre)} ${it.cantidad > 1 ? '× ' + it.cantidad : ''}</span><span>${fmtMoney(it.precio * (it.cantidad || 1))}</span></div>`).join('')}</div>
    ${fila('Subtotal', fmtMoney(v.subtotal))}${fila('Descuento', '-' + fmtMoney(v.descuento))}
    ${Number(v.impuesto) ? fila('IVA', fmtMoney(v.impuesto)) : ''}${fila('Total', fmtMoney(v.total), true)}
    ${fila('Pagado', fmtMoney(v.pagado))}${saldo > 0.001 && !['anulado', 'reembolsado'].includes(v.estado_pago) ? fila('Saldo', fmtMoney(saldo)) : ''}
    <p style="margin-top:10px;color:var(--ink-soft);font-size:12.5px;">Estado: ${vcEsc(v.estado_pago)}${v.usuario_nombre ? ' · Registró: ' + vcEsc(v.usuario_nombre) : ''}${v.motivo_anulacion ? '<br>Anulación: ' + vcEsc(v.motivo_anulacion) : ''}</p>
    <button class="btn btn-ghost btn-sm" onclick="vcImprimirVenta(_ventas.find(x=>x.id===${v.id}))">${ICON_PRINT} Imprimir</button>`;
  abrirModal('mComprobante');
}

// ══════════════════════════════════════════════════════════════
// FICHA DEL PACIENTE (solo resumen — sin historia clínica)
// ══════════════════════════════════════════════════════════════
let _fpPacienteActivo = null;
async function abrirFichaPaciente(id) {
  await asegurarPacientesCargados();
  _fpPacienteActivo = _pacientes.find(p => p.id === id);
  if (!_fpPacienteActivo) return;
  document.getElementById('fp_nombre').textContent = _fpPacienteActivo.nombre;
  document.getElementById('fp_sub').textContent = `${_fpPacienteActivo.especie || ''} ${_fpPacienteActivo.raza ? '· ' + _fpPacienteActivo.raza : ''} — Tutor: ${_fpPacienteActivo.cliente_nombre}`;
  document.getElementById('fp_avatar').innerHTML = _fpPacienteActivo.foto_url
    ? `<img src="${_fpPacienteActivo.foto_url}" style="width:100%;height:100%;object-fit:cover;border-radius:14px;">`
    : ICON_PAW;
  const p = _fpPacienteActivo;
  document.getElementById('fp_contenido').innerHTML = `
    <div class="ficha-grid">
      <div class="ficha-item"><span class="ficha-label">Sexo</span><span class="ficha-val">${p.sexo || '—'}</span></div>
      <div class="ficha-item"><span class="ficha-label">Peso</span><span class="ficha-val">${p.peso ? p.peso + ' kg' : '—'}</span></div>
      <div class="ficha-item"><span class="ficha-label">Color</span><span class="ficha-val">${p.color || '—'}</span></div>
      <div class="ficha-item"><span class="ficha-label">Microchip</span><span class="ficha-val">${p.microchip || '—'}</span></div>
    </div>
    ${p.alergias ? `<div class="ficha-dr-box"><div class="ficha-dr-label ico-txt">${ICON_ALERT} Alergias</div><div class="ficha-dr-txt">${p.alergias}</div></div>` : ''}
  `;
  abrirModal('mFichaPaciente');
}



function fpNuevaVenta() {
  cerrarModal('mFichaPaciente');
  ir('ventas');
  abrirCrearVenta().then(() => {
    document.getElementById('ve_cliente_id').value = _fpPacienteActivo.cliente_id;
    poblarPacientesDeCliente('ve_paciente_id', _fpPacienteActivo.cliente_id).then(() => {
      document.getElementById('ve_paciente_id').value = _fpPacienteActivo.id;
      document.getElementById('ve_abono').value = '';
      document.getElementById('ve_abono_w').style.display = 'none';
      document.getElementById('ve_abono').value=''; document.getElementById('ve_abono_w').style.display='none';
    });
  });
}

// ══════════════════════════════════════════════════════════════
// BÚSQUEDA GLOBAL
// ══════════════════════════════════════════════════════════════
let _searchTimer = null;
function buscarGlobal(term) {
  clearTimeout(_searchTimer);
  const box = document.getElementById('searchResults');
  if (!term.trim()) { box.classList.remove('open'); return; }
  _searchTimer = setTimeout(async () => {
    const d = await api('/api/buscar?q=' + encodeURIComponent(term), { headers: authHeaders() });
    if (!d.ok) return;
    let html = '';
    if (d.pacientes.length) {
      html += '<div class="search-results-group">Pacientes</div>';
      html += d.pacientes.map(p => `<div class="search-result-item" onclick="cerrarBusqueda();abrirFichaPaciente(${p.id})"><span class="ico-txt">${ICON_PAW} ${p.nombre}</span><span style="color:var(--ink-soft);">${p.cliente_nombre}</span></div>`).join('');
    }
    if (d.clientes.length) {
      html += '<div class="search-results-group">Clientes</div>';
      html += d.clientes.map(c => `<div class="search-result-item" onclick="cerrarBusqueda();ir('clientes')"><span class="ico-txt"><svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/></svg> ${c.nombre}</span><span style="color:var(--ink-soft);">${c.telefono || ''}</span></div>`).join('');
    }
    if (!html) html = '<div class="search-empty">Sin resultados</div>';
    box.innerHTML = html;
    box.classList.add('open');
  }, 300);
}
function cerrarBusqueda() {
  document.getElementById('searchResults').classList.remove('open');
  document.getElementById('globalSearch').value = '';
}
document.addEventListener('click', (e) => {
  const wrap = document.querySelector('.search-bar-wrap');
  if (wrap && !wrap.contains(e.target)) document.getElementById('searchResults')?.classList.remove('open');
});

// ══════════════════════════════════════════════════════════════
// ATENCIÓN — sala de espera / registrar llegada
// ══════════════════════════════════════════════════════════════
let _atenciones = [];
const prioridadLabel = { emergencia: 'Emergencia', urgente: 'Urgente', prioritario: 'Prioritario', normal: 'Normal' };
const estadoAtencionLabel = { llegada: 'Llegada', triaje: 'Triaje', espera: 'En espera', llamado: 'Llamado', consulta: 'Consulta', diagnostico: 'Diagnóstico', tratamiento: 'Tratamiento', venta: 'Venta/Pago', seguimiento: 'Seguimiento', cerrada: 'Cerrada' };
// flujoEstadosRecepcion se queda igual:
const flujoEstadosRecepcion = ['llegada','triaje','espera'];

async function cargarAtenciones() {
  await asegurarVeterinariosCargados();
  const d = await api('/api/atenciones', { headers: authHeaders() });
  _atenciones = d.ok ? d.atenciones : [];
  renderAtenciones();
}
function renderAtenciones() {
  const box = document.getElementById('atencionLista');
  if (!_atenciones.length) { box.innerHTML = '<p style="color:var(--ink-soft);font-size:13.5px;">No hay pacientes en atención activa.</p>'; return; }
  box.innerHTML = _atenciones.map(a => {
    const idx = flujoEstadosRecepcion.indexOf(a.estado);
    const siguiente = idx >= 0 ? flujoEstadosRecepcion[idx + 1] : null;
    return `
    <div class="atencion-card ${a.prioridad}">
      <div style="flex:1;">
        <strong>${a.paciente_nombre}</strong> <span style="color:var(--ink-soft);font-size:13px;">— ${a.cliente_nombre}</span>
        <div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap;">
          <span class="badge b-${a.prioridad}">${prioridadLabel[a.prioridad]}</span>
          <span class="badge b-grey">${estadoAtencionLabel[a.estado]}</span>
          ${a.veterinario_nombre ? `<span class="badge b-primary">${a.veterinario_nombre}</span>` : `<select onchange="asignarVeterinario(${a.id}, this.value)" style="padding:2px 6px;border-radius:6px;border:1px solid var(--border);font-size:11.5px;">${['<option value="">Asignar vet.</option>'].concat(_veterinarios.map(v=>`<option value="${v.id}">${v.nombre}</option>`)).join('')}</select>`}
        </div>
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-ghost btn-sm" onclick="abrirFichaPaciente(${a.paciente_id})">Ver ficha</button>
        ${siguiente ? `<button class="btn btn-primary btn-sm" onclick="avanzarAtencion(${a.id},'${siguiente}')">Avanzar → ${estadoAtencionLabel[siguiente]}</button>` : ''}
      </div>
    </div>`;
  }).join('');
}
async function asignarVeterinario(id, veterinario_id) {
  if (!veterinario_id) return;
  const d = await api(`/api/atenciones/${id}/asignar`, { method: 'PUT', headers: authHeaders(), body: JSON.stringify({ veterinario_id }) });
  if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
  toast('Veterinario asignado', 'verde');
  cargarAtenciones();
}
async function avanzarAtencion(id, estado) {
  const d = await api(`/api/atenciones/${id}/estado`, { method: 'PUT', headers: authHeaders(), body: JSON.stringify({ estado }) });
  if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
  toast('Atención actualizada', 'verde');
  cargarAtenciones();
}
async function abrirCrearAtencion() {
  await Promise.all([asegurarClientesCargados(), asegurarVeterinariosCargados()]);
  poblarSelectClientes('at_cliente_id');
  poblarSelectVeterinarios('at_veterinario_id');
  document.getElementById('at_paciente_id').innerHTML = '<option value="">— Selecciona un cliente primero —</option>';
  document.getElementById('at_origen').value = 'sin_cita';
  document.getElementById('at_prioridad').value = 'normal';
  abrirModal('mAtencion');
}
async function guardarAtencion() {
  const cliente_id = document.getElementById('at_cliente_id').value;
  const paciente_id = document.getElementById('at_paciente_id').value;
  if (!cliente_id || !paciente_id) { toast('Selecciona cliente y mascota', 'rojo'); return; }
  const origen = document.getElementById('at_origen').value;
  let cita_id = null, vetCita = null;
  if (origen === 'con_cita') {
    const c = await api('/api/citas?hoy=1', { headers: authHeaders() });
    const cita = (c.ok ? c.citas : []).find(x => String(x.paciente_id) === String(paciente_id) && ['pendiente', 'confirmada'].includes(x.estado));
    if (!cita) { toast('Esa mascota no tiene cita pendiente hoy. Usa "Sin cita" si llegó sin agendar', 'rojo'); return; }
    cita_id = cita.id; vetCita = cita.veterinario_id;
  }
  const body = {
    cliente_id, paciente_id, cita_id, origen,
    veterinario_id: document.getElementById('at_veterinario_id').value || vetCita || null,
    prioridad: document.getElementById('at_prioridad').value,
  };
  const d = await api('/api/atenciones', { method: 'POST', headers: authHeaders(), body: JSON.stringify(body) });
  if (!d.ok) { toast(d.error || 'Error', 'rojo'); return; }
  toast('Llegada registrada', 'verde');
  cerrarModal('mAtencion');
  cargarAtenciones();
}


// Nombre en el saludo
(function(){
  const n = String((user && user.nombre) || '').trim().split(' ')[0];
  document.getElementById('dashNombre').textContent = (n && isNaN(n)) ? n : 'Recepción';
})();

// Cola de atención (llámala con tu lista de atenciones en espera)
// Cola de atención: muestra 3 y permite expandir
let _colaExpandida = false;
let _colaLista = [];
const COLA_LIMITE = 3;

function renderColaDashboard(lista) {
  if (lista) _colaLista = lista;
  const box = document.getElementById('inicioCola');
  if (!_colaLista.length) {
    box.innerHTML = '<div class="cola-empty">Sin pacientes en espera</div>';
    return;
  }
  const visibles = _colaExpandida ? _colaLista : _colaLista.slice(0, COLA_LIMITE);
  const ocultos = _colaLista.length - COLA_LIMITE;

  box.innerHTML = visibles.map((a, i) => `
    <div class="cola-item">
      <span class="cola-dot ${a.prioridad === 'urgente' || a.prioridad === 'emergencia' ? 'rojo' : (a.origen === 'sin_cita' ? 'naranja' : '')}"></span>
      <div><div class="cola-name">${i + 1}. ${a.paciente_nombre || '—'}</div>
      <div class="cola-sub">${a.origen === 'con_cita' ? 'Con cita' : 'Sin cita'}</div></div>
    </div>`).join('')
    + (_colaLista.length > COLA_LIMITE
      ? `<button type="button" class="cola-toggle" onclick="toggleCola()">${_colaExpandida ? 'Ver menos ▲' : `Ver ${ocultos} más ▼`}</button>`
      : '');
}
function toggleCola() {
  _colaExpandida = !_colaExpandida;
  renderColaDashboard();
}

// ══════════════════════════════════════════════════════════════
// INIT
// ══════════════════════════════════════════════════════════════
cargarInicio();