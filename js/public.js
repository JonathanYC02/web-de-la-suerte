let RIFA_ACTUAL = null;
let NUMEROS = [];
let SELECCIONADOS = [];
let countdownInterval = null;
let pollInterval = null;
let ruletaResizeTimer = null;
let RESERVANDO = false;

const COMPRADOR_STORAGE_KEY = "wdls_comprador_v1";

function getParam(name) { return new URLSearchParams(window.location.search).get(name); }

function showToast(msg, type = "info") {
  const cont = document.getElementById("toastContainer");
  if (!cont) return;
  const t = document.createElement("div");
  t.className = "toast " + type;
  t.textContent = msg;
  cont.appendChild(t);
  setTimeout(() => { t.style.opacity = "0"; setTimeout(() => t.remove(), 400); }, 3500);
}

function ocultarPreloader() {
  const pre = document.getElementById("preloader");
  if (!pre) return;
  pre.classList.add("hidden");
  setTimeout(() => pre.remove(), 500);
}

function cargarCompradorGuardado() {
  try {
    const raw = localStorage.getItem(COMPRADOR_STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    const nombreEl = document.getElementById("compradorNombre");
    const telEl = document.getElementById("compradorTelefono");
    const correoEl = document.getElementById("compradorCorreo");
    if (nombreEl && !nombreEl.value && saved.nombre) nombreEl.value = saved.nombre;
    if (telEl && !telEl.value && saved.telefono) telEl.value = saved.telefono;
    if (correoEl && !correoEl.value && saved.correo) correoEl.value = saved.correo;
  } catch (_) {}
}

function guardarComprador(nombre, telefono, correo) {
  try {
    localStorage.setItem(COMPRADOR_STORAGE_KEY, JSON.stringify({
      nombre: nombre || "",
      telefono: telefono || "",
      correo: correo || ""
    }));
  } catch (_) {}
}

function renderDatosBancarios(rifa) {
  const box = document.getElementById("bancoBox") || document.getElementById("datosPagoBox");
  if (!box || !rifa) return;

  const precio = Number(rifa.precio || 0);
  const tieneDatos = Boolean(rifa.banco || rifa.cuenta || rifa.cedula || rifa.titular);

  if (precio <= 0 || !tieneDatos) {
    box.style.display = "none";
    box.innerHTML = "";
    return;
  }

  box.style.display = "block";
  box.innerHTML = `
    <div style="font-weight:800;color:var(--gold-light);margin-bottom:6px;">🏦 Datos para Transferencia</div>
    <div style="font-size:0.86rem;color:#cbd5e1;line-height:1.5;">
      ${rifa.banco ? `<div><strong>Banco:</strong> ${rifa.banco}</div>` : ""}
      ${rifa.cuenta ? `<div><strong>Cuenta:</strong> ${rifa.cuenta}</div>` : ""}
      ${rifa.cedula ? `<div><strong>Cédula / RUC:</strong> ${rifa.cedula}</div>` : ""}
      ${rifa.titular ? `<div><strong>Titular:</strong> ${rifa.titular}</div>` : ""}
    </div>
  `;
}

function setEstadoBotonReserva(ocupado) {
  const btn = document.querySelector(".btn-whatsapp");
  if (!btn) return;
  if (!btn.dataset.defaultText) btn.dataset.defaultText = btn.textContent.trim();
  btn.disabled = ocupado;
  btn.textContent = ocupado ? "⏳ Reservando..." : btn.dataset.defaultText;
}

async function cargarRifa({ silent = false } = {}) {
  const idRifa = getParam("rifa");
  if (!idRifa) {
    document.getElementById("rifaNombre").textContent = "Falta parámetro ?rifa=ID";
    ocultarPreloader();
    return;
  }
  const res = await API.request("getRifaPublica", { idRifa });
  if (!res.ok) {
    if (!silent) document.getElementById("rifaNombre").textContent = res.error || "Rifa no encontrada";
    ocultarPreloader();
    return;
  }
  RIFA_ACTUAL = res.rifa;
  NUMEROS = res.numeros || [];

  const disponiblesSet = new Set(NUMEROS.filter(n => n.estado === "disponible").map(n => n.numero));
  SELECCIONADOS = SELECCIONADOS.filter(n => disponiblesSet.has(n));

  renderRifa();
  renderCarrito();
  renderDatosBancarios(RIFA_ACTUAL);
  iniciarCronometro();
  renderRuleta();
  ocultarPreloader();
}

function renderRifa() {
  document.getElementById("rifaNombre").textContent = RIFA_ACTUAL.nombre;
  document.getElementById("rifaId").textContent = "ID: #" + RIFA_ACTUAL.idRifa;
  const precio = Number(RIFA_ACTUAL.precio || 0);
  document.getElementById("rifaPrecio").textContent = precio === 0 ? "GRATIS ($0.00)" : "$" + precio.toFixed(2) + " USD";
  document.getElementById("rifaDesc").textContent = RIFA_ACTUAL.descripcion || "";
  document.getElementById("rifaEstado").textContent = (RIFA_ACTUAL.estado || "activa").toUpperCase();

  const imgBox = document.getElementById("rifaImagenBox");
  if (imgBox) {
    if (RIFA_ACTUAL.imagenUrl) {
      imgBox.style.display = "block";
      imgBox.innerHTML = `<img src="${RIFA_ACTUAL.imagenUrl}" alt="Premio" class="rifa-banner-img" />`;
    } else imgBox.style.display = "none";
  }

  const total = NUMEROS.length || 1;
  const vendidos = NUMEROS.filter(n => n.estado === "vendido").length;
  const reservados = NUMEROS.filter(n => n.estado === "reservado").length;
  const disponibles = NUMEROS.filter(n => n.estado === "disponible").length;
  const pct = Math.round((vendidos / total) * 100);

  document.getElementById("statDisponibles").textContent = disponibles;
  document.getElementById("statVendidos").textContent = vendidos;
  document.getElementById("statPremios").textContent = RIFA_ACTUAL.cantidadPremios || 1;
  document.getElementById("statLimite").textContent = RIFA_ACTUAL.limitePorPersona > 0 ? RIFA_ACTUAL.limitePorPersona : "Sin límite";

  document.getElementById("progressFill").style.width = pct + "%";
  document.getElementById("progressText").textContent =
    `${pct}% Vendido (${vendidos} / ${total} números) • ${reservados} reservados`;

  const grid = document.getElementById("numbersGrid");
  grid.innerHTML = "";
  NUMEROS.forEach(n => {
    const btn = document.createElement("div");
    const sel = SELECCIONADOS.includes(n.numero);
    btn.className = `num-btn ${n.estado}${sel ? " seleccionado" : ""}`;
    const icon = sel ? "✅" : (n.estado === "disponible" ? "✨" : (n.estado === "reservado" ? "⏳" : "🔒"));
    btn.innerHTML = `<span class="num">${n.numero}</span><span class="status">${icon} ${sel ? "ELEGIDO" : n.estado}</span>`;
    if (n.estado === "disponible" && RIFA_ACTUAL.estado === "activa") {
      btn.onclick = () => toggleNumero(n.numero);
    }
    grid.appendChild(btn);
  });

  if (RIFA_ACTUAL.estado === "finalizada" && Array.isArray(RIFA_ACTUAL.ganadores) && RIFA_ACTUAL.ganadores.length) {
    mostrarGanadoresPublico(RIFA_ACTUAL.ganadores);
  }
}

function toggleNumero(num) {
  const idx = SELECCIONADOS.indexOf(num);
  if (idx === -1) {
    if (RIFA_ACTUAL.limitePorPersona > 0 && SELECCIONADOS.length >= RIFA_ACTUAL.limitePorPersona) {
      return showToast(`Máximo ${RIFA_ACTUAL.limitePorPersona} números por persona.`, "error");
    }
    SELECCIONADOS.push(num);
  } else {
    SELECCIONADOS.splice(idx, 1);
  }
  renderRifa();
  renderCarrito();
}

function renderCarrito() {
  const list = document.getElementById("cartList");
  if (!SELECCIONADOS.length) {
    list.innerHTML = `<span style="color:var(--muted);font-size:0.85rem;">Ningún número seleccionado aún</span>`;
  } else {
    list.innerHTML = SELECCIONADOS.map(n => `<span class="chip">🎟 ${n}</span>`).join("");
  }
  const precio = Number(RIFA_ACTUAL ? RIFA_ACTUAL.precio || 0 : 0);
  const total = SELECCIONADOS.length * precio;
  document.getElementById("cartTotal").textContent = precio === 0 ? "GRATIS ($0.00)" : "$" + total.toFixed(2);
}

function limpiarCarrito() {
  SELECCIONADOS = [];
  renderRifa();
  renderCarrito();
}

async function reservarYWhatsApp() {
  if (RESERVANDO) return;
  if (!SELECCIONADOS.length) return showToast("Selecciona al menos un número.", "error");

  const nombre = document.getElementById("compradorNombre").value.trim();
  const telefono = document.getElementById("compradorTelefono").value.trim();
  const correo = document.getElementById("compradorCorreo").value.trim();
  if (!nombre || !telefono) return showToast("Ingresa tu nombre y teléfono.", "error");

  RESERVANDO = true;
  setEstadoBotonReserva(true);

  const numsSnapshot = [...SELECCIONADOS];
  try {
    const res = await API.request("reservar", {
      idRifa: RIFA_ACTUAL.idRifa, numeros: numsSnapshot, nombre, telefono, correo
    });
    if (!res.ok) {
      showToast(res.error || "No se pudo reservar", "error");
      await cargarRifa({ silent: true });
      return;
    }

    guardarComprador(nombre, telefono, correo);

    const precio = Number(RIFA_ACTUAL.precio || 0);
    const total = numsSnapshot.length * precio;
    const texto = encodeURIComponent(
      `Deseo reservar estos números, espero confirmación.\n` +
      `Rifa: "${RIFA_ACTUAL.nombre}" (ID: ${RIFA_ACTUAL.idRifa})\n` +
      `🎟 Números: ${numsSnapshot.join(", ")}\n` +
      `💰 Total: ${precio === 0 ? "GRATIS ($0.00)" : "$" + total.toFixed(2) + " USD"}\n` +
      `👤 Nombre: ${nombre}\n📱 Teléfono: ${telefono}\n` +
      (correo ? `📧 Correo: ${correo}\n` : "") +
      `📍 Retiro de premios: horario habitual en Puesto #243, 2.º piso, Mercado Municipal José Mascote (Guayaquil).`
    );
    if (res.whatsappOrganizador) {
      window.open(`https://wa.me/${res.whatsappOrganizador}?text=${texto}`, "_blank");
    }
    showToast("Reserva enviada. Espera confirmación.", "success");
    SELECCIONADOS = [];
    await cargarRifa({ silent: true });
  } finally {
    RESERVANDO = false;
    setEstadoBotonReserva(false);
  }
}

/* ───────────── CRONÓMETRO ───────────── */
function iniciarCronometro() {
  if (countdownInterval) { clearInterval(countdownInterval); countdownInterval = null; }
  const box = document.getElementById("countdownBox");
  if (!box) return;
  if (!RIFA_ACTUAL || !RIFA_ACTUAL.fechaSorteo) { box.style.display = "none"; return; }

  const target = new Date(RIFA_ACTUAL.fechaSorteo).getTime();
  if (Number.isNaN(target)) { box.style.display = "none"; return; }

  box.style.display = "block";
  const fechaEl = document.getElementById("countdownDate");
  if (fechaEl) fechaEl.textContent = "Fecha del sorteo: " + new Date(target).toLocaleString();

  const update = () => {
    const diff = target - Date.now();
    if (diff <= 0) {
      document.getElementById("cdDias").textContent = "00";
      document.getElementById("cdHoras").textContent = "00";
      document.getElementById("cdMin").textContent = "00";
      document.getElementById("cdSeg").textContent = "00";
      clearInterval(countdownInterval);
      countdownInterval = null;
      return;
    }
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff / 3600000) % 24);
    const m = Math.floor((diff / 60000) % 60);
    const s = Math.floor((diff / 1000) % 60);
    document.getElementById("cdDias").textContent = String(d).padStart(2, "0");
    document.getElementById("cdHoras").textContent = String(h).padStart(2, "0");
    document.getElementById("cdMin").textContent = String(m).padStart(2, "0");
    document.getElementById("cdSeg").textContent = String(s).padStart(2, "0");
  };
  update();
  countdownInterval = setInterval(update, 1000);
}

/* ───────────── RULETA CÍCLICA CSS PURA (> 2x ANCHO, CERO HUECOS) ───────────── */
function renderRuleta() {
  const track = document.getElementById("ruletaTrack");
  if (!track || !RIFA_ACTUAL) return;

  if (RIFA_ACTUAL.estado === "finalizada" && Array.isArray(RIFA_ACTUAL.ganadores) && RIFA_ACTUAL.ganadores.length) {
    track.classList.remove("animating");
    track.classList.add("finalizada");
    track.style.removeProperty("--ruleta-dur");
    track.innerHTML = RIFA_ACTUAL.ganadores.map((g, i) =>
      `<div class="ruleta-item ${i === 0 ? "active" : ""}">${g.numero}</div>`
    ).join("");
    return;
  }

  track.classList.remove("finalizada");
  const base = NUMEROS.length ? NUMEROS.map(n => n.numero) : ["01","02","03","04","05","06","07","08","09"];
  const containerWidth = (track.parentElement && track.parentElement.clientWidth) || window.innerWidth || 800;
  const itemApproxWidth = window.innerWidth <= 480 ? 58 : (window.innerWidth <= 768 ? 64 : 80);
  const baseWidth = Math.max(base.length * itemApproxWidth, 120);

  const halfReps = Math.max(2, Math.ceil((containerWidth * 1.5) / baseWidth));
  const halfBlock = [];
  for (let i = 0; i < halfReps; i++) halfBlock.push(...base);

  const fullLoop = [...halfBlock, ...halfBlock];
  track.innerHTML = fullLoop.map(num => `<div class="ruleta-item">${num}</div>`).join("");

  const dur = Math.min(90, Math.max(18, halfBlock.length * 0.45));
  track.style.setProperty("--ruleta-dur", `${dur}s`);
  track.classList.remove("animating");
  void track.offsetWidth;
  track.classList.add("animating");
}

/* Ganadores solo lectura (sin botón de WhatsApp en vista pública) */
function mostrarGanadoresPublico(ganadores) {
  const banner = document.getElementById("ganadoresBanner");
  if (!banner) return;
  banner.style.display = "block";
  banner.innerHTML = `<h3 class="ganadores-title">🏆 ¡Tenemos Ganadores! 🏆</h3>` +
    ganadores.map(g => `
      <div class="card card-glow ganador-card">
        <div class="ganador-puesto">🏆 Puesto #${g.puesto}</div>
        <div class="ganador-numero">${g.numero}</div>
        <div class="ganador-nombre">${g.nombre}</div>
      </div>
    `).join("");
}

window.addEventListener("resize", () => {
  clearTimeout(ruletaResizeTimer);
  ruletaResizeTimer = setTimeout(renderRuleta, 200);
});

document.addEventListener("DOMContentLoaded", cargarCompradorGuardado);
cargarCompradorGuardado();
cargarRifa();
pollInterval = setInterval(() => {
  if (RIFA_ACTUAL && RIFA_ACTUAL.estado === "activa") cargarRifa({ silent: true });
}, 15000);
