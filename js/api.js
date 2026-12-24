const API = {
  async request(action, data = {}, token = "") {
    const body = JSON.stringify({ action, data, token });
    const res = await fetch(window.APP_CONFIG.API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: body
    });
    return await res.json();
  },

  getToken() { return localStorage.getItem("wls_token") || ""; },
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