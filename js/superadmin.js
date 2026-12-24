function showToast(msg, type = "info") {
  const c = document.getElementById("toastContainer");
  const t = document.createElement("div");
  t.className = "toast " + type;
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => { t.style.opacity = "0"; setTimeout(() => t.remove(), 400); }, 3500);
}

function showModal(html) {
  const mc = document.getElementById("modalContainer");
  mc.innerHTML = `<div class="modal-backdrop"><div class="card card-glow modal-box">${html}</div></div>`;
  mc.style.display = "block";
}
function closeModal() {
  const mc = document.getElementById("modalContainer");
  mc.innerHTML = "";
  mc.style.display = "none";
}

function ocultarPreloader() {
  const pre = document.getElementById("preloader");
  if (!pre) return;
  pre.classList.add("hidden");
  setTimeout(() => pre.remove(), 500);
}

let DATA_GLOBAL = { organizadores: [], rifas: [] };

async function cargarPanel() {
  const res = await API.request("getSuperAdminPanel", {}, API.getToken());
  ocultarPreloader();
  if (!res.ok) {
    showToast(res.error || "No autorizado", "error");
    setTimeout(() => location.href = "login.html", 1000);
    return;
  }

  DATA_GLOBAL = res;
  renderOrganizadores();
  renderRifas();
}

function renderOrganizadores() {
  const cont = document.getElementById("listaOrganizadores");
  if (!DATA_GLOBAL.organizadores.length) {
    cont.innerHTML = "<p style='color:var(--muted);'>No hay organizadores aún.</p>";
    return;
  }

  cont.innerHTML = DATA_GLOBAL.organizadores.map(o => `
    <div class="card" style="margin-bottom:10px;padding:14px;border:1px solid ${o.estado === 'activo' ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.35)'};">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
        <div>
          <strong>${o.nombre}</strong> <span style="color:var(--muted);">(${o.usuario})</span><br/>
          <span style="font-size:0.82rem;color:var(--muted);">📱 ${o.telefono}</span><br/>
          <span style="font-size:0.82rem;">🎟 Rifa: <strong style="color:${o.idRifa ? 'var(--gold-light)' : 'var(--muted)'};">${o.idRifa || 'Sin rifa'}</strong></span>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;">
          <span class="badge ${o.estado === 'activo' ? 'badge-activa' : 'badge-finalizada'}" style="font-size:0.68rem;">${o.estado.toUpperCase()}</span>
        </div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">
        ${o.idRifa ? `<button class="btn-outline" onclick="desvincularRifa('${o.usuario}')">🔓 Desvincular rifa</button>` : ``}
        <button class="btn-outline" onclick="editarOrganizador('${o.usuario}', '${(o.nombre||'').replace(/'/g,"\\'")}', '${o.telefono||''}')">✏️ Editar</button>
        <button class="${o.estado === 'activo' ? 'btn-danger' : 'btn-green'}" onclick="toggleEstado('${o.usuario}','${o.estado}')">
          ${o.estado === 'activo' ? '⛔ Desactivar' : '✅ Reactivar'}
        </button>
      </div>
    </div>
  `).join("");
}

function renderRifas() {
  const tbody = document.querySelector("#tablaRifas tbody");
  if (!DATA_GLOBAL.rifas.length) {
    tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;color:var(--muted);">No hay rifas registradas.</td></tr>`;
    return;
  }
  tbody.innerHTML = DATA_GLOBAL.rifas.map(r => {
    const badgeClass = r.estado === 'activa' ? 'badge-activa' : (r.estado === 'finalizada' ? 'badge-finalizada' : 'badge-finalizada');
    const link = `rifa.html?rifa=${r.idRifa}`;
    return `
      <tr>
        <td><strong style="color:var(--gold-light);">${r.idRifa}</strong></td>
        <td>${r.nombre}</td>
        <td>$${r.precio.toFixed(2)}</td>
        <td>${r.cantidad}</td>
        <td>${r.vendidos}</td>
        <td>${r.reservados}</td>
        <td>${r.cantidadPremios}</td>
        <td><span class="badge ${badgeClass}">${r.estado.toUpperCase()}</span></td>
        <td>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <a href="${link}" target="_blank" class="btn-outline" style="text-decoration:none;padding:6px 10px;font-size:0.78rem;">👁 Ver</a>
            ${r.estado === 'activa' ? `<button class="btn-danger" onclick="cancelarRifa('${r.idRifa}')">🚫 Cancelar</button>` : ``}
            <button class="btn-danger" onclick="eliminarRifa('${r.idRifa}')">🗑 Eliminar</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

async function crearOrganizador() {
  const nombre = document.getElementById("orgNombre").value.trim();
  const telefono = document.getElementById("orgTelefono").value.trim();
  if (!nombre || !telefono) return showToast("Ingresa nombre y teléfono.", "error");

  const res = await API.request("crearOrganizador", { nombre, telefono }, API.getToken());
  if (!res.ok) return showToast(res.error, "error");

  document.getElementById("credencialesOut").innerHTML = `
    <div class="card card-glow" style="padding:14px;">
      <div style="margin-bottom:6px;">Usuario: <strong style="color:var(--gold-light);">${res.usuario}</strong></div>
      <div style="margin-bottom:10px;">Contraseña: <strong style="color:var(--gold-light);">${res.password}</strong></div>
      <button class="btn-outline" onclick="navigator.clipboard.writeText('Usuario: ${res.usuario} | Clave: ${res.password}');showToast('Copiado','success')">Copiar credenciales</button>
    </div>`;
  document.getElementById("orgNombre").value = "";
  document.getElementById("orgTelefono").value = "";
  showToast("Organizador creado", "success");
  cargarPanel();
}

function editarOrganizador(usuario, nombre, telefono) {
  showModal(`
    <h3 style="color:var(--gold-light);">Editar Organizador</h3>
    <p style="color:var(--muted);font-size:0.85rem;">Usuario: <strong>${usuario}</strong></p>
    <div class="form-group"><label>Nombre</label><input class="input" id="editNombre" value="${nombre}" /></div>
    <div class="form-group"><label>Teléfono</label><input class="input" id="editTelefono" value="${telefono}" /></div>
    <div style="display:flex;gap:10px;justify-content:flex-end;">
      <button class="btn-outline" onclick="closeModal()">Cancelar</button>
      <button class="btn-gold" onclick="guardarEdicion('${usuario}')">Guardar</button>
    </div>
  `);
}

async function guardarEdicion(usuario) {
  const nombre = document.getElementById("editNombre").value.trim();
  const telefono = document.getElementById("editTelefono").value.trim();
  const res = await API.request("editarOrganizador", { usuario, nombre, telefono }, API.getToken());
  closeModal();
  if (!res.ok) return showToast(res.error, "error");
  showToast("Organizador actualizado", "success");
  cargarPanel();
}

async function toggleEstado(usuario, estadoActual) {
  const accion = estadoActual === 'activo' ? 'desactivar' : 'reactivar';
  const res = await API.request("toggleEstadoOrganizador", { usuario }, API.getToken());
  if (!res.ok) return showToast(res.error, "error");
  showToast(`Cuenta ${accion}da`, "success");
  cargarPanel();
}

function desvincularRifa(usuario) {
  showModal(`
    <h3 style="color:var(--gold-light);">Desvincular Rifa</h3>
    <p style="margin:10px 0;">¿Seguro que deseas desvincular la rifa del organizador <strong>${usuario}</strong>? Podrá crear una nueva rifa al iniciar sesión.</p>
    <div style="display:flex;gap:10px;justify-content:flex-end;">
      <button class="btn-outline" onclick="closeModal()">Cancelar</button>
      <button class="btn-gold" onclick="confirmarDesvincular('${usuario}')">Sí, desvincular</button>
    </div>
  `);
}

async function confirmarDesvincular(usuario) {
  const res = await API.request("desvincularRifaUsuario", { usuario }, API.getToken());
  closeModal();
  if (!res.ok) return showToast(res.error, "error");
  showToast("Rifa desvinculada", "success");
  cargarPanel();
}

function cancelarRifa(idRifa) {
  showModal(`
    <h3 style="color:var(--gold-light);">Cancelar Rifa ${idRifa}</h3>
    <p style="margin:10px 0;color:var(--muted);">La rifa pasará a estado <strong>cancelada</strong>, sus números se liberarán y el organizador quedará desvinculado. Podrás eliminarla definitivamente después.</p>
    <div style="display:flex;gap:10px;justify-content:flex-end;">
      <button class="btn-outline" onclick="closeModal()">Cancelar</button>
      <button class="btn-danger" onclick="confirmarCancelar('${idRifa}')">Sí, cancelar rifa</button>
    </div>
  `);
}

async function confirmarCancelar(idRifa) {
  const res = await API.request("cancelarRifaSuper", { idRifa }, API.getToken());
  closeModal();
  if (!res.ok) return showToast(res.error, "error");
  showToast("Rifa cancelada y números liberados", "success");
  cargarPanel();
}

function eliminarRifa(idRifa) {
  showModal(`
    <h3 style="color:#f87171;">Eliminar Rifa ${idRifa}</h3>
    <p style="margin:10px 0;color:var(--muted);">Se borrarán <strong>todos</strong> los números, historial y la fila de la rifa. Esta acción no se puede deshacer.</p>
    <div style="display:flex;gap:10px;justify-content:flex-end;">
      <button class="btn-outline" onclick="closeModal()">Cancelar</button>
      <button class="btn-danger" onclick="confirmarEliminar('${idRifa}')">Sí, eliminar definitivamente</button>
    </div>
  `);
}

async function confirmarEliminar(idRifa) {
  const res = await API.request("eliminarRifaSuper", { idRifa }, API.getToken());
  closeModal();
  if (!res.ok) return showToast(res.error, "error");
  showToast("Rifa y datos eliminados", "success");
  cargarPanel();
}

async function limpiarCanceladas() {
  const res = await API.request("limpiarCanceladas", {}, API.getToken());
  if (!res.ok) return showToast(res.error, "error");
  showToast(`Rifas canceladas eliminadas: ${res.eliminadas}`, "success");
  cargarPanel();
}

cargarPanel();