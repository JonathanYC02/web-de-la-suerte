let PANEL = null;
let SEL_ADMIN = [];
let CREANDO_RIFA = false;

function showToast(msg, type = "info") {
  const c = document.getElementById("toastContainer");
  if (!c) return;
  const t = document.createElement("div");
  t.className = "toast " + type;
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => {
    t.style.opacity = "0";
    setTimeout(() => t.remove(), 400);
  }, 3500);
}

function showModal(html) {
  const mc = document.getElementById("modalContainer");
  if (!mc) return;
  mc.innerHTML = `<div class="modal-backdrop"><div class="card card-glow modal-box">${html}</div></div>`;
  mc.style.display = "block";
}

function closeModal() {
  const mc = document.getElementById("modalContainer");
  if (!mc) return;
  mc.innerHTML = "";
  mc.style.display = "none";
}

function ocultarPreloader() {
  const pre = document.getElementById("preloader");
  if (!pre) return;
  pre.classList.add("hidden");
  setTimeout(() => pre.remove(), 500);
}

function formatPrecioLabel(precio) {
  const val = Number(precio || 0);
  return val === 0 ? "GRATIS ($0.00)" : `$${val.toFixed(2)} USD`;
}

function parseNumerosStr(raw) {
  if (Array.isArray(raw)) {
    return [...new Set(
      raw
        .map(s => String(s || "").trim())
        .filter(s => s && !/^\d{4}-\d{2}-\d{2}T/.test(s))
    )];
  }
  const str = String(raw || "").trim();
  if (!str || /^\d{4}-\d{2}-\d{2}T/.test(str)) return [];
  return [...new Set(
    str
      .split(",")
      .map(s => s.trim())
      .filter(Boolean)
  )];
}

function escapeAttr(val) {
  return String(val || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function cargarPanel() {
  const res = await API.request("getPanelOrganizador", {}, API.getToken());
  ocultarPreloader();

  if (!res.ok) {
    if (/no autorizado|sesi[oó]n/i.test(String(res.error || "")) && typeof API.clearSession === "function") {
      API.clearSession();
    }
    showToast(res.error || "Sesión inválida", "error");
    setTimeout(() => (location.href = "login.html"), 1200);
    return;
  }

  PANEL = res;

  if (!PANEL.rifa || !PANEL.rifa.idRifa) {
    document.getElementById("sinRifaBox").style.display = "block";
    document.getElementById("panelRifa").style.display = "none";
    return;
  }

  document.getElementById("sinRifaBox").style.display = "none";
  document.getElementById("panelRifa").style.display = "block";

  document.getElementById("adminRifaNombre").textContent =
    PANEL.rifa.nombre + " — ID: #" + PANEL.rifa.idRifa;

  const linkPublico = `${window.location.origin}${window.location.pathname.replace("admin.html", "rifa.html")}?rifa=${PANEL.rifa.idRifa}`;
  const limiteTxt = Number(PANEL.rifa.limitePorPersona || 0) > 0
    ? `Máx. ${PANEL.rifa.limitePorPersona}/persona`
    : "Sin límite/persona";

  document.getElementById("adminRifaMeta").innerHTML =
    `${formatPrecioLabel(PANEL.rifa.precio)} • Estado: <strong>${escapeAttr(PANEL.rifa.estado.toUpperCase())}</strong> • Premios: ${PANEL.rifa.cantidadPremios || 1} • ${limiteTxt} • Link: <a href="${linkPublico}" target="_blank" style="color:var(--gold-light);">${linkPublico}</a>`;

  renderGridAdmin();
  renderHistorial();
  renderResultadoSorteo();

  if (window.OrgUI && typeof window.OrgUI.renderKPIs === "function") {
    window.OrgUI.renderKPIs(PANEL.rifa, PANEL.numeros || []);
  }
}

function renderGridAdmin() {
  const grid = document.getElementById("adminGrid");
  grid.innerHTML = "";
  (PANEL.numeros || []).forEach(n => {
    const btn = document.createElement("div");
    const sel = SEL_ADMIN.includes(n.numero);
    btn.className = `num-btn ${n.estado}${sel ? " seleccionado" : ""}`;
    btn.innerHTML = `<span class="num">${escapeAttr(n.numero)}</span>
                     <span class="status">${escapeAttr(n.estado)}${n.nombre ? " • " + escapeAttr(n.nombre.split(" ")[0]) : ""}</span>`;
    if (n.estado === "reservado" && PANEL.rifa.estado === "activa") {
      btn.onclick = () => abrirModalReserva(n);
    }
    grid.appendChild(btn);
  });
}

function abrirModalReserva(n) {
  const safeNombre = (n.nombre || "").replace(/'/g, "\\'");
  const safeTel = (n.telefono || "").replace(/'/g, "\\'");
  const safeCorreo = (n.correo || "").replace(/'/g, "\\'");
  showModal(`
    <h3 style="color:var(--gold-light);">Número ${escapeAttr(n.numero)} — Reservado</h3>
    <p style="margin:10px 0;color:var(--muted);">
      Comprador: <strong>${escapeAttr(n.nombre || "Sin nombre")}</strong><br/>
      Teléfono: <strong>${escapeAttr(n.telefono || "—")}</strong><br/>
      Correo: <strong>${escapeAttr(n.correo || "—")}</strong>
    </p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end;margin-top:16px;">
      <button class="btn-outline" onclick="closeModal()">Cerrar</button>
      <button class="btn-danger" onclick="cancelarReserva('${escapeAttr(n.numero)}')">Cancelar reserva</button>
      <button class="btn-green" onclick="confirmarReserva('${escapeAttr(n.numero)}', '${safeNombre}', '${safeTel}', '${safeCorreo}')">Confirmar pago</button>
    </div>
  `);
}

async function confirmarReserva(numero, nombre, telefono, correo) {
  closeModal();
  const nums = parseNumerosStr(numero);
  if (!nums.length) return showToast("Número no válido.", "error");

  const res = await API.request("confirmarReserva", {
    numeros: nums, nombre, telefono, correo
  }, API.getToken());
  if (!res.ok) {
    showToast(res.error || "No se pudo confirmar", "error");
    return cargarPanel();
  }
  showToast("Pago confirmado. Número vendido.", "success");
  cargarPanel();
}

async function confirmarDesdeHistorial(idx) {
  const h = (PANEL && PANEL.historial && PANEL.historial[idx]) || null;
  if (!h) return;
  const nums = parseNumerosStr(h.numeros);
  if (!nums.length) return showToast("Fila con números inválidos o convertidos en fecha. Revisa la hoja.", "error");

  const res = await API.request("confirmarReserva", {
    numeros: nums,
    nombre: h.nombre || "",
    telefono: h.telefono || "",
    correo: h.correo || ""
  }, API.getToken());
  if (!res.ok) {
    showToast(res.error || "No se pudo confirmar", "error");
    return cargarPanel();
  }
  showToast(`Confirmados: ${nums.join(", ")}`, "success");
  cargarPanel();
}

async function cancelarDesdeHistorial(idx) {
  const h = (PANEL && PANEL.historial && PANEL.historial[idx]) || null;
  if (!h) return;
  const nums = parseNumerosStr(h.numeros);
  if (!nums.length) return showToast("Fila con números inválidos o convertidos en fecha. Revisa la hoja.", "error");

  const res = await API.request("cancelarReserva", { numeros: nums }, API.getToken());
  if (!res.ok) {
    showToast(res.error || "No se pudo cancelar", "error");
    return cargarPanel();
  }
  showToast(`Reserva cancelada: ${nums.join(", ")}`, "info");
  cargarPanel();
}

function pedirCancelarVentaHistorial(idx) {
  const h = (PANEL && PANEL.historial && PANEL.historial[idx]) || null;
  if (!h) return;
  const nums = parseNumerosStr(h.numeros);
  if (!nums.length) return showToast("Fila con números inválidos o convertidos en fecha. Revisa la hoja.", "error");

  showModal(`
    <h3 style="color:#f87171;">Cancelar venta confirmada</h3>
    <p style="margin:10px 0;color:var(--muted);">
      Comprador: <strong>${escapeAttr(h.nombre || "Sin nombre")}</strong><br/>
      Números a liberar: <strong>${escapeAttr(nums.join(", "))}</strong>
    </p>
    <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px;">
      <button class="btn-outline" onclick="closeModal()">Volver</button>
      <button class="btn-danger" id="btnConfirmCancelVenta" onclick="confirmarCancelarVentaHistorial(${idx})">Sí, cancelar venta</button>
    </div>
  `);
}

async function confirmarCancelarVentaHistorial(idx) {
  const btn = document.getElementById("btnConfirmCancelVenta");
  if (btn) btn.disabled = true;
  closeModal();

  const h = (PANEL && PANEL.historial && PANEL.historial[idx]) || null;
  if (!h) return;
  const nums = parseNumerosStr(h.numeros);
  if (!nums.length) return showToast("No hay números válidos para cancelar.", "error");

  const res = await API.request("cancelarVenta", {
    numeros: nums,
    nombre: h.nombre || "",
    telefono: h.telefono || "",
    correo: h.correo || ""
  }, API.getToken());
  if (!res.ok) {
    showToast(res.error || "No se pudo cancelar la venta", "error");
    return cargarPanel();
  }
  showToast(`Venta cancelada y números liberados: ${nums.join(", ")}`, "info");
  cargarPanel();
}

async function confirmarTodasReservas() {
  const pendientes = (PANEL && PANEL.numeros ? PANEL.numeros : []).filter(n => n.estado === "reservado");
  if (!pendientes.length) {
    return showToast("No hay reservas pendientes por confirmar.", "info");
  }

  const btn = document.getElementById("btnConfirmarTodas");
  if (btn) btn.disabled = true;

  const res = await API.request("confirmarTodasReservas", {}, API.getToken());
  if (!res.ok) {
    if (btn) btn.disabled = false;
    showToast(res.error || "No se pudieron confirmar todas las reservas.", "error");
    return cargarPanel();
  }

  showToast(`Se confirmaron ${res.confirmados || pendientes.length} reservas.`, "success");
  cargarPanel();
}

async function cancelarReserva(numero) {
  closeModal();
  const nums = parseNumerosStr(numero);
  if (!nums.length) return showToast("Número no válido.", "error");

  const res = await API.request("cancelarReserva", { numeros: nums }, API.getToken());
  if (!res.ok) {
    showToast(res.error || "No se pudo cancelar", "error");
    return cargarPanel();
  }
  showToast("Reserva cancelada. Número disponible nuevamente.", "info");
  cargarPanel();
}

async function registrarFisica() {
  const numero = document.getElementById("fisNumero").value.trim();
  const nombre = document.getElementById("fisNombre").value.trim();
  const telefono = document.getElementById("fisTelefono").value.trim();

  if (!numero || !nombre || !telefono) {
    return showToast("Completa número, nombre y teléfono para la venta física.", "error");
  }

  const res = await API.request("ventaFisica", { numero, nombre, telefono }, API.getToken());
  if (!res.ok) return showToast(res.error, "error");

  document.getElementById("fisNumero").value = "";
  document.getElementById("fisNombre").value = "";
  document.getElementById("fisTelefono").value = "";
  showToast("Venta física agregada correctamente.", "success");
  cargarPanel();
}

function renderHistorial() {
  const tbody = document.querySelector("#tablaHistorial tbody");
  const hist = PANEL.historial || [];
  if (!hist.length) {
    tbody.innerHTML = `<tr><td colspan="8">Sin movimientos aún</td></tr>`;
    return;
  }

  const estadoMap = new Map();
  (PANEL.numeros || []).forEach(n => estadoMap.set(String(n.numero), n.estado));

  tbody.innerHTML = hist.map((h, idx) => {
    const estado = String(h.estado || "").toLowerCase();
    const nums = parseNumerosStr(h.numeros);
    const tieneReservadoActivo = nums.some(num => estadoMap.get(num) === "reservado");
    const tieneVendidoActivo = nums.some(num => estadoMap.get(num) === "vendido");

    let accionesHtml = `<span style="color:var(--muted);font-size:0.78rem;">—</span>`;
    if (estado === "reservado" && tieneReservadoActivo) {
      accionesHtml = `
        <div class="hist-actions">
          <button class="btn-green btn-xs" onclick="confirmarDesdeHistorial(${idx})">Confirmar</button>
          <button class="btn-danger btn-xs" onclick="cancelarDesdeHistorial(${idx})">Cancelar</button>
        </div>
      `;
    } else if ((estado === "confirmado" || estado === "vendido") && tieneVendidoActivo) {
      accionesHtml = `
        <div class="hist-actions">
          <button class="btn-danger btn-xs" onclick="pedirCancelarVentaHistorial(${idx})">Cancelar venta</button>
        </div>
      `;
    }

    const numsTexto = nums.length ? nums.join(", ") : "Dato corrupto (revisar hoja)";

    return `
      <tr>
        <td>${h.fecha ? new Date(h.fecha).toLocaleString() : "—"}</td>
        <td>${escapeAttr(h.nombre || "—")}</td>
        <td>${escapeAttr(h.telefono || "—")}</td>
        <td>${escapeAttr(h.correo || "—")}</td>
        <td>${escapeAttr(numsTexto)}</td>
        <td>${escapeAttr(h.estado || "—")}</td>
        <td>${escapeAttr(h.tipo || "—")}</td>
        <td class="no-print">${accionesHtml}</td>
      </tr>
    `;
  }).join("");
}

function renderResultadoSorteo() {
  const box = document.getElementById("resultadoSorteoBox");
  const ganadores = Array.isArray(PANEL.rifa.ganadores) ? PANEL.rifa.ganadores : [];
  if (PANEL.rifa.estado === "finalizada" && ganadores.length) {
    box.style.display = "block";
    box.innerHTML = `<div class="card" style="padding:14px;">
      <strong style="color:var(--gold-light);">🎉 Sorteo finalizado — Ganadores registrados</strong>
      <div style="color:var(--muted);font-size:0.86rem;margin-top:4px;">
        Usa los botones de WhatsApp de abajo para notificar a cada ganador.
      </div>
    </div>`;
  } else {
    box.style.display = "none";
    box.innerHTML = "";
  }
}

async function crearRifa() {
  if (CREANDO_RIFA) return;
  CREANDO_RIFA = true;

  const btn = document.querySelector("#sinRifaBox .btn-gold");
  if (btn) { btn.disabled = true; btn.textContent = "Creando rifa..."; }

  const precioRaw = Number(document.getElementById("newPrecio").value);
  const precio = Number.isNaN(precioRaw) || precioRaw < 0 ? 0 : precioRaw;
  const fechaEl = document.getElementById("newFechaSorteo");
  const limiteEl = document.getElementById("newLimitePersona");

  const payload = {
    nombre: document.getElementById("newNombre").value.trim(),
    precio,
    cantidadNumeros: Number(document.getElementById("newCantidad").value),
    cantidadPremios: Number(document.getElementById("newPremios").value || 1),
    fechaSorteo: fechaEl ? fechaEl.value : "",
    limitePorPersona: limiteEl ? Math.max(0, Number(limiteEl.value || 0)) : 0,
    whatsappOrganizador: document.getElementById("newWhatsapp").value.trim(),
    descripcion: document.getElementById("newDesc").value.trim(),
    banco: document.getElementById("newBanco").value.trim(),
    cuenta: document.getElementById("newCuenta").value.trim(),
    cedula: document.getElementById("newCedula").value.trim(),
    titular: document.getElementById("newTitular").value.trim(),
    imagenUrl: document.getElementById("newImagen").value.trim()
  };

  const res = await API.request("crearRifa", payload, API.getToken());

  if (!res.ok) {
    CREANDO_RIFA = false;
    if (btn) { btn.disabled = false; btn.textContent = "🚀 Crear Rifa Inmutable"; }
    return showToast(res.error, "error");
  }

  const linkCompleto = `${window.location.origin}${window.location.pathname.replace("admin.html", "rifa.html")}?rifa=${res.idRifa}`;
  const waMsg = encodeURIComponent(`¡Participa en mi rifa "${payload.nombre}"! Entra aquí: ${linkCompleto}`);

  showModal(`
    <h3 style="color:var(--gold-light);">✅ Rifa creada correctamente</h3>
    <p style="margin:10px 0;color:var(--muted);">Guarda o comparte este enlace:</p>
    <div class="form-group">
      <input class="input" id="linkOut" value="${linkCompleto}" readonly />
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px;">
      <button class="btn-gold" onclick="copiarEnlace('${linkCompleto}')">Copiar enlace</button>
      <a class="btn-green" target="_blank" href="https://wa.me/?text=${waMsg}" style="text-decoration:none;display:inline-flex;align-items:center;">Compartir por WhatsApp</a>
      <button class="btn-gold" onclick="irALaRifa('${res.idRifa}')">Ir a la Rifa →</button>
    </div>
  `);

  setTimeout(() => {
    if (document.getElementById("modalContainer").style.display !== "none") {
      irALaRifa(res.idRifa);
    }
  }, 4000);
}

function irALaRifa(idRifa) {
  window.location.href = `rifa.html?rifa=${idRifa}`;
}

function copiarEnlace(link) {
  navigator.clipboard.writeText(link).then(() => showToast("Enlace copiado al portapapeles", "success"));
}

function ejecutarSorteo() {
  showModal(`
    <h3 style="color:var(--gold-light);">🎲 Confirmar Sorteo</h3>
    <p style="margin:12px 0;color:var(--muted);">
      Se elegirán al azar los ganadores entre todos los números confirmados como vendidos.<br/>
      Tu panel y el resultado seguirán vigentes por <strong>3 horas</strong> para que los compradores consulten.
    </p>
    <div style="display:flex;gap:10px;justify-content:flex-end;">
      <button class="btn-outline" onclick="closeModal()">Cancelar</button>
      <button class="btn-gold" onclick="confirmarSorteo()">Sí, ejecutar sorteo</button>
    </div>
  `);
}

async function confirmarSorteo() {
  closeModal();
  const res = await API.request("ejecutarSorteo", {}, API.getToken());
  if (!res.ok) return showToast(res.error, "error");

  const ganadoresHtml = res.ganadores.map(g =>
    `<div style="margin:6px 0;">🏆 <strong>Puesto #${g.puesto}:</strong> Número ${g.numero} — ${g.nombre}</div>`
  ).join("");

  showModal(`
    <h3 style="color:var(--gold-light);">🎉 Sorteo Finalizado</h3>
    <div style="margin:14px 0;">${ganadoresHtml}</div>
    <button class="btn-gold" onclick="closeModal();cargarPanel()">Ver resultado en el panel</button>
  `);
}

cargarPanel();
