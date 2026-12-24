async function cargarRifasActivas() {
  const grid = document.getElementById("rifasGrid");
  const res = await API.request("getRifasActivas", {});
  if (!res.ok || !res.rifas || !res.rifas.length) {
    grid.innerHTML = `<p style="color:var(--muted);grid-column:1/-1;">No hay rifas activas en este momento.</p>`;
    ocultarPreloader();
    return;
  }
  grid.innerHTML = res.rifas.map(r => `
    <div class="card card-glow rifa-card" onclick="irARifa('${r.idRifa}')">
      ${r.imagenUrl ? `<img src="${r.imagenUrl}" class="rifa-card-img" alt="premio" />` : `<div class="rifa-card-img placeholder">🍀</div>`}
      <div class="rifa-card-body">
        <span class="badge badge-activa">ACTIVA</span>
        <h3>${r.nombre}</h3>
        <p>${r.descripcion || "Participa por tu número de la suerte."}</p>
        <div class="rifa-card-meta">
          <span>💵 $${r.precio.toFixed(2)} USD</span>
          <span>🎯 ${r.cantidadNumeros} números</span>
          <span>🏆 ${r.cantidadPremios} premio(s)</span>
        </div>
        <button class="btn-gold" style="width:100%;justify-content:center;margin-top:12px;">Ver y participar →</button>
      </div>
    </div>
  `).join("");
  ocultarPreloader();
}

function irARifa(idRifa) {
  window.location.href = `rifa.html?rifa=${idRifa}`;
}

function ocultarPreloader() {
  const pre = document.getElementById("preloader");
  if (!pre) return;
  pre.classList.add("hidden");
  setTimeout(() => pre.remove(), 500);
}

cargarRifasActivas();