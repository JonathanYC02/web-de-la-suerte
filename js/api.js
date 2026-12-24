const API = {
  _storageGet(key) {
    try {
      return localStorage.getItem(key) || "";
    } catch (_) {
      return "";
    }
  },

  _storageSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (_) {}
  },

  _storageRemove(key) {
    try {
      localStorage.removeItem(key);
    } catch (_) {}
  },

  async request(action, data = {}, token = "", timeoutMs = 25000) {
    const apiUrl = window.APP_CONFIG && String(window.APP_CONFIG.API_URL || "").trim();
    if (!apiUrl || !/^https?:\/\//i.test(apiUrl)) {
      return { ok: false, error: "Configuración de API faltante o inválida (API_URL)." };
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

      let parsed;
      try {
        parsed = JSON.parse(rawText);
      } catch (_) {
        const pareceHtml = /<!doctype html|<html/i.test(rawText);
        return {
          ok: false,
          error: pareceHtml
            ? "El servidor devolvió HTML (revisa permisos o implementación de Apps Script)."
            : "La respuesta del servidor no es JSON válido."
        };
      }

      if (!parsed || typeof parsed !== "object") {
        return { ok: false, error: "Respuesta vacía o inválida del servidor." };
      }

      if (typeof parsed.ok !== "boolean") {
        return { ...parsed, ok: !parsed.error };
      }

      return parsed;
    } catch (err) {
      if (err && err.name === "AbortError") {
        return { ok: false, error: "La consulta tardó demasiado. Intenta de nuevo." };
      }
      return { ok: false, error: "Error de red al comunicarse con el servidor." };
    } finally {
      clearTimeout(timerId);
    }
  },

  getToken() { return this._storageGet("wls_token"); },
  getRifaId() { return this._storageGet("wls_idRifa"); },
  setSession(token, rol, nombre, idRifa) {
    this._storageSet("wls_token", token || "");
    this._storageSet("wls_rol", rol || "");
    this._storageSet("wls_nombre", nombre || "");
    this._storageSet("wls_idRifa", idRifa || "");
  },
  clearSession() {
    this._storageRemove("wls_token");
    this._storageRemove("wls_rol");
    this._storageRemove("wls_nombre");
    this._storageRemove("wls_idRifa");
  }
};
