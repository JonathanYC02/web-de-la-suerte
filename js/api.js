const API = {
  async request(action, data = {}, token = "", timeoutMs = 15000) {
    const apiUrl = window.APP_CONFIG && window.APP_CONFIG.API_URL;
    if (!apiUrl) {
      return { ok: false, error: "Configuración de API faltante (API_URL)." };
    }

    const controller = new AbortController();
    const timerId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const body = JSON.stringify({ action, data, token });
      const res = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body,
        signal: controller.signal
      });

      const rawText = await res.text();
      if (!res.ok) {
        return { ok: false, error: `Error HTTP ${res.status} al conectar con el servidor.` };
      }

      try {
        return JSON.parse(rawText);
      } catch (_) {
        return { ok: false, error: "La respuesta del servidor no es JSON válido." };
      }
    } catch (err) {
      if (err && err.name === "AbortError") {
        return { ok: false, error: "La consulta tardó demasiado. Intenta de nuevo." };
      }
      return { ok: false, error: "Error de red al comunicarse con el servidor." };
    } finally {
      clearTimeout(timerId);
    }
  },

  getToken() { return localStorage.getItem("wls_token") || ""; },
  getRifaId() { return localStorage.getItem("wls_idRifa") || ""; },
  setSession(token, rol, nombre, idRifa) {
    localStorage.setItem("wls_token", token);
    localStorage.setItem("wls_rol", rol);
    localStorage.setItem("wls_nombre", nombre || "");
    localStorage.setItem("wls_idRifa", idRifa || "");
  },
  clearSession() {
    localStorage.removeItem("wls_token");
    localStorage.removeItem("wls_rol");
    localStorage.removeItem("wls_nombre");
    localStorage.removeItem("wls_idRifa");
  }
};
