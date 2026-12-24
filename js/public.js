let RIFA_ACTUAL = null;
let NUMEROS = [];
let SELECCIONADOS = [];
let countdownInterval = null;
let pollInterval = null;
let ruletaResizeTimer = null;
let RESERVANDO = false;
let ultimaFirmaRuleta = "";
let ULTIMO_WA_NUMERO = "";
let ULTIMO_WA_MENSAJE = "";

const COMPRADOR_STORAGE_KEY = "wdls_comprador_v1";

function getParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function esUrlImagenSegura(url) {
  const s = String(url || "").trim();
  return /^https?:\/\//i.test(s);
}

function showToast(msg, type = "info") {
  const cont = document.getElementById("toastContainer");
  if (!cont) return;
  const t = document.createElement("div");
  t.className = "toast " + type;
  t.textContent = msg;
  cont.appendChild(t);
  setTimeout(() => {
    t.style.opacity = "0";
    setTimeout(() => t.remove(), 400);
  }, 3500);
}

function ocultarPreloader() {
  const pre = document.getElementById("preloader");
  if (!pre) return;
  pre.classList.add("hidden");
  setTimeout(() => {
    if (pre && pre.parentNode) pre.remove();
  }, 500);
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
      ${rifa.banco ? `<div><strong>Banco:</strong> ${escapeHtml(rifa.banco)}</div>` : ""}
      ${rifa.cuenta ? `<div><strong>Cuenta:</strong> ${escapeHtml(rifa.cuenta)}</div>` : ""}
      ${rifa.cedula ? `<div><strong>Cédula / RUC:</strong> ${escapeHtml(rifa.cedula)}</div>` : ""}
      ${rifa.titular ? `<div><strong>Titular:</strong> ${escapeHtml(rifa.titular)}</div>` : ""}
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

function getEstadoLabel(estado, seleccionado) {
  const compact = window.innerWidth <= 480;
  if (seleccionado) return compact ? "✅ ELEG." : "✅ ELEGIDO";
  if (estado === "disponible") return compact ? "✨ LIBRE" : "✨ disponible";
  if (estado === "reservado") return compact ? "⏳ RES." : "⏳ reservado";
  return compact ? "🔒 VEND." : "🔒 vendido";
}

function mostrarRespaldoWhatsApp(numero, mensajePlain, urlWa) {
  ULTIMO_WA_NUMERO = String(numero || "").replace(/\D/g, "");
  ULTIMO_WA_MENSAJE = String(mensajePlain || "");

  const box = document.getElementById("reservaFallbackBox");
  const destino = document.getElementById("reservaDestinoTxt");
  const area = document.getElementById("reservaMensajeCopy");
  const link = document.getElementById("btnAbrirWaManual");
  if (!box || !area || !link) return;

  if (destino) {
    destino.textContent = ULTIMO_WA_NUMERO
      ? `Número organizador: +${ULTIMO_WA_NUMERO}`
      : "Número organizador no disponible";
  }
  area.value = ULTIMO_WA_MENSAJE;
  link.href = urlWa || "#";
  box.style.display = "block";
}

async function copiarAlPortapapeles(texto, okMsg) {
  try {
    await navigator.clipboard.writeText(texto);
    showToast(okMsg, "success");
  } catch (_) {
    const area = document.getElementById("reservaMensajeCopy");
    if (area) {
      area.focus();
      area.select();
      document.execCommand("copy");
      showToast(okMsg, "success");
    }
  }
}

function copiarTextoReserva() {
  if (!ULTIMO_WA_MENSAJE) return showToast("No hay mensaje para copiar.", "error");
  copiarAlPortapapeles(ULTIMO_WA_MENSAJE, "Mensaje copiado.");
}

function copiarNumeroOrganizador() {
  if (!ULTIMO_WA_NUMERO) return showToast("No hay número para copiar.", "error");
  copiarAlPortapapeles(ULTIMO_WA_NUMERO, "Número copiado.");
}

async function cargarRifa({ silent = false } = {}) {
  const idRifa = getParam("rifa");
  try {
    if (!idRifa) {
      const titleEl = document.getElementById("rifaNombre");
      if (titleEl) titleEl.textContent = "Falta parámetro ?rifa=ID";
      return;
    }

    const res = await API.request("getRifaPublica", { idRifa });
    if (!res || !res.ok) {
      if (!silent) {
        const titleEl = document.getElementById("rifaNombre");
        if (titleEl) titleEl.textContent = (res && res.error) || "Rifa no encontrada";
      }
      return;
    }

    const fechaAnterior = RIFA_ACTUAL ? RIFA_ACTUAL.fechaSorteo : "";
    RIFA_ACTUAL = res.rifa;
    NUMEROS = res.numeros || [];

    const disponiblesSet = new Set(
      NUMEROS.filter(n => n.estado === "disponible").map(n => String(n.numero))
    );
    SELECCIONADOS = SELECCIONADOS.filter(n => disponiblesSet.has(String(n)));

    renderRifa();
    renderCarrito();
    renderDatosBancarios(RIFA_ACTUAL);

    if (!countdownInterval || fechaAnterior !== (RIFA_ACTUAL.fechaSorteo || "")) {
      iniciarCronometro();
    }

    const firmaActual = `${RIFA_ACTUAL.estado}|${NUMEROS.length}|${(RIFA_ACTUAL.ganadores || []).map(g => g.numero).join(",")}`;
    if (firmaActual !== ultimaFirmaRuleta) {
      ultimaFirmaRuleta = firmaActual;
      renderRuleta();
    }
  } catch (_) {
    if (!silent) showToast("Error al cargar la rifa.", "error");
  } finally {
    ocultarPreloader();
  }
}

function renderRifa() {
  if (!RIFA_ACTUAL) return;

  const nombreEl = document.getElementById("rifaNombre");
  const idEl = document.getElementById("rifaId");
  const precioEl = document.getElementById("rifaPrecio");
  const descEl = document.getElementById("rifaDesc");
  const estadoEl = document.getElementById("rifaEstado");

  if (nombreEl) nombreEl.textContent = RIFA_ACTUAL.nombre || "";
  if (idEl) idEl.textContent = "ID: #" + (RIFA_ACTUAL.idRifa || "");
  const precio = Number(RIFA_ACTUAL.precio || 0);
  if (precioEl) precioEl.textContent = precio === 0 ? "GRATIS ($0.00)" : "$" + precio.toFixed(2) + " USD";
  if (descEl) descEl.textContent = RIFA_ACTUAL.descripcion || "";
  if (estadoEl) estadoEl.textContent = (RIFA_ACTUAL.estado || "activa").toUpperCase();

  const imgBox = document.getElementById("rifaImagenBox");
  if (imgBox) {
    if (esUrlImagenSegura(RIFA_ACTUAL.imagenUrl)) {
      imgBox.style.display = "block";
      imgBox.innerHTML = `<img src="${escapeHtml(RIFA_ACTUAL.imagenUrl)}" alt="Premio" class="rifa-banner-img" />`;
    } else {
      imgBox.style.display = "none";
      imgBox.innerHTML = "";
    }
  }

  const total = NUMEROS.length || 1;
  const vendidos = NUMEROS.filter(n => n.estado === "vendido").length;
  const reservados = NUMEROS.filter(n => n.estado === "reservado").length;
  const disponibles = NUMEROS.filter(n => n.estado === "disponible").length;
  const pct = Math.round((vendidos / total) * 100);

  const statDisp = document.getElementById("statDisponibles");
  const statVend = document.getElementById("statVendidos");
  const statPrem = document.getElementById("statPremios");
  const statLim = document.getElementById("statLimite");
  const progFill = document.getElementById("progressFill");
  const progText = document.getElementById("progressText");

  if (statDisp) statDisp.textContent = disponibles;
  if (statVend) statVend.textContent = vendidos;
  if (statPrem) statPrem.textContent = RIFA_ACTUAL.cantidadPremios || 1;
  if (statLim) statLim.textContent = RIFA_ACTUAL.limitePorPersona > 0 ? RIFA_ACTUAL.limitePorPersona : "Sin límite";
  if (progFill) progFill.style.width = pct + "%";
  if (progText) progText.textContent = `${pct}% Vendido (${vendidos} / ${total} números) • ${reservados} reservados`;

  const grid = document.getElementById("numbersGrid");
  if (grid) {
    grid.innerHTML = "";
    NUMEROS.forEach(n => {
      const numStr = String(n.numero);
      const btn = document.createElement("div");
      const sel = SELECCIONADOS.includes(numStr);
      btn.className = `num-btn ${n.estado}${sel ? " seleccionado" : ""}`;
      btn.innerHTML = `<span class="num">${escapeHtml(numStr)}</span><span class="status">${getEstadoLabel(n.estado, sel)}</span>`;
      if (n.estado === "disponible" && RIFA_ACTUAL.estado === "activa") {
        btn.onclick = () => toggleNumero(numStr);
      }
      grid.appendChild(btn);
    });
  }

  if (RIFA_ACTUAL.estado === "finalizada" && Array.isArray(RIFA_ACTUAL.ganadores) && RIFA_ACTUAL.ganadores.length) {
    mostrarGanadoresPublico(RIFA_ACTUAL.ganadores);
  }
}

function toggleNumero(num) {
  const numStr = String(num);
  const idx = SELECCIONADOS.indexOf(numStr);
  if (idx === -1) {
    if (RIFA_ACTUAL && RIFA_ACTUAL.limitePorPersona > 0 && SELECCIONADOS.length >= RIFA_ACTUAL.limitePorPersona) {
      return showToast(`Máximo ${RIFA_ACTUAL.limitePorPersona} números por persona.`, "error");
    }
    SELECCIONADOS.push(numStr);
  } else {
    SELECCIONADOS.splice(idx, 1);
  }
  renderRifa();
  renderCarrito();
}

function renderCarrito() {
  const list = document.getElementById("cartList");
  const totalEl = document.getElementById("cartTotal");
  if (!list) return;

  if (!SELECCIONADOS.length) {
    list.innerHTML = `<span style="color:var(--muted);font-size:0.85rem;">Ningún número seleccionado aún</span>`;
  } else {
    list.innerHTML = SELECCIONADOS.map(n => `<span class="chip">🎟 ${escapeHtml(n)}</span>`).join("");
  }

  if (totalEl) {
    const precio = Number(RIFA_ACTUAL ? RIFA_ACTUAL.precio || 0 : 0);
    const total = SELECCIONADOS.length * precio;
    totalEl.textContent = precio === 0 ? "GRATIS ($0.00)" : "$" + total.toFixed(2);
  }
}

function limpiarCarrito() {
  SELECCIONADOS = [];
  renderRifa();
  renderCarrito();
}

async function reservarYWhatsApp() {
  if (RESERVANDO) return;
  if (!SELECCIONADOS.length) return showToast("Selecciona al menos un número.", "error");
  if (!RIFA_ACTUAL) return showToast("La rifa aún no ha cargado.", "error");

  const nombreEl = document.getElementById("compradorNombre");
  const telEl = document.getElementById("compradorTelefono");
  const correoEl = document.getElementById("compradorCorreo");
  const nombre = nombreEl ? nombreEl.value.trim() : "";
  const telefono = telEl ? telEl.value.trim() : "";
  const correo = correoEl ? correoEl.value.trim() : "";
  if (!nombre || !telefono) return showToast("Ingresa tu nombre y teléfono.", "error");

  RESERVANDO = true;
  setEstadoBotonReserva(true);

  const numsSnapshot = [...SELECCIONADOS];
  try {
    const res = await API.request("reservar", {
      idRifa: RIFA_ACTUAL.idRifa,
      numeros: numsSnapshot,
      nombre,
      telefono,
      correo
    });

    if (!res || !res.ok) {
      showToast((res && res.error) || "No se pudo reservar", "error");
      await cargarRifa({ silent: true });
      return;
    }

    guardarComprador(nombre, telefono, correo);

    const precio = Number(RIFA_ACTUAL.precio || 0);
    const total = numsSnapshot.length * precio;
    const mensajePlain =
      `Deseo reservar estos números, espero confirmación.\n` +
      `Rifa: "${RIFA_ACTUAL.nombre}" (ID: ${RIFA_ACTUAL.idRifa})\n` +
      `🎟 Números: ${numsSnapshot.join(", ")}\n` +
      `💰 Total: ${precio === 0 ? "GRATIS ($0.00)" : "$" + total.toFixed(2) + " USD"}\n` +
      `👤 Nombre: ${nombre}\n📱 Teléfono: ${telefono}\n` +
      (correo ? `📧 Correo: ${correo}\n` : "") +
      `📍 Retiro de premios: horario habitual en Puesto #243, 2.º piso, Mercado Municipal José Mascote (Guayaquil).`;

    const texto = encodeURIComponent(mensajePlain);
    const urlWa = res.whatsappOrganizador
      ? `https://wa.me/${res.whatsappOrganizador}?text=${texto}`
      : "";

    mostrarRespaldoWhatsApp(res.whatsappOrganizador, mensajePlain, urlWa);

    if (urlWa) {
      const win = window.open(urlWa, "_blank", "noopener,noreferrer");
      if (!win) {
        showToast("Reserva lista. Usa 'Copiar mensaje' y 'Copiar número' abajo.", "info");
      }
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
  if (countdownInterval) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }
  const box = document.getElementById("countdownBox");
  if (!box) return;
  if (!RIFA_ACTUAL || !RIFA_ACTUAL.fechaSorteo) {
    box.style.display = "none";
    return;
  }

  const target = new Date(RIFA_ACTUAL.fechaSorteo).getTime();
  if (Number.isNaN(target)) {
    box.style.display = "none";
    return;
  }

  box.style.display = "block";
  const fechaEl = document.getElementById("countdownDate");
  if (fechaEl) fechaEl.textContent = "Fecha del sorteo: " + new Date(target).toLocaleString();

  const update = () => {
    const diff = target - Date.now();
    const dEl = document.getElementById("cdDias");
    const hEl = document.getElementById("cdHoras");
    const mEl = document.getElementById("cdMin");
    const sEl = document.getElementById("cdSeg");
    if (!dEl || !hEl || !mEl || !sEl) return;

    if (diff <= 0) {
      dEl.textContent = "00";
      hEl.textContent = "00";
      mEl.textContent = "00";
      sEl.textContent = "00";
      clearInterval(countdownInterval);
      countdownInterval = null;
      return;
    }
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff / 3600000) % 24);
    const m = Math.floor((diff / 60000) % 60);
    const s = Math.floor((diff / 1000) % 60);
    dEl.textContent = String(d).padStart(2, "0");
    hEl.textContent = String(h).padStart(2, "0");
    mEl.textContent = String(m).padStart(2, "0");
    sEl.textContent = String(s).padStart(2, "0");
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
      `<div class="ruleta-item ${i === 0 ? "active" : ""}">${escapeHtml(g.numero)}</div>`
    ).join("");
    return;
  }

  track.classList.remove("finalizada");
  const base = NUMEROS.length
    ? NUMEROS.map(n => String(n.numero))
    : ["01", "02", "03", "04", "05", "06", "07", "08", "09"];
  const containerWidth = (track.parentElement && track.parentElement.clientWidth) || window.innerWidth || 800;
  const itemApproxWidth = window.innerWidth <= 480 ? 58 : (window.innerWidth <= 768 ? 64 : 80);
  const baseWidth = Math.max(base.length * itemApproxWidth, 120);

  const halfReps = Math.max(2, Math.ceil((containerWidth * 1.5) / baseWidth));
  const halfBlock = [];
  for (let i = 0; i < halfReps; i++) halfBlock.push(...base);

  const fullLoop = [...halfBlock, ...halfBlock];
  track.innerHTML = fullLoop.map(num => `<div class="ruleta-item">${escapeHtml(num)}</div>`).join("");

  const dur = Math.min(90, Math.max(18, halfBlock.length * 0.45));
  track.style.setProperty("--ruleta-dur", `${dur}s`);
  track.classList.remove("animating");
  void track.offsetWidth;
  track.classList.add("animating");
}

function mostrarGanadoresPublico(ganadores) {
  const banner = document.getElementById("ganadoresBanner");
  if (!banner) return;
  banner.style.display = "block";
  banner.innerHTML = `<h3 class="ganadores-title">🏆 ¡Tenemos Ganadores! 🏆</h3>` +
    ganadores.map(g => `
      <div class="card card-glow ganador-card">
        <div class="ganador-puesto">🏆 Puesto #${escapeHtml(g.puesto)}</div>
        <div class="ganador-numero">${escapeHtml(g.numero)}</div>
        <div class="ganador-nombre">${escapeHtml(g.nombre)}</div>
      </div>
    `).join("");
}

window.addEventListener("resize", () => {
  clearTimeout(ruletaResizeTimer);
  ruletaResizeTimer = setTimeout(() => {
    renderRifa();
    renderRuleta();
  }, 200);
});

document.addEventListener("DOMContentLoaded", () => {
  cargarCompradorGuardado();
  cargarRifa();
});

setTimeout(ocultarPreloader, 6000);

pollInterval = setInterval(() => {
  if (!document.hidden && RIFA_ACTUAL && RIFA_ACTUAL.estado === "activa") {
    cargarRifa({ silent: true });
  }
}, 15000);
