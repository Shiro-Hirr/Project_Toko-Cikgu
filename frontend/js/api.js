// ==========================================
// 1. KONFIGURASI BASE URL API (LOKAL vs VERCEL)
// ==========================================
const API_BASE_URL =
    window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost"
        ? "http://127.0.0.1:8000"
        : "https://projek-pkk-api.vercel.app";

const BASE_URL = API_BASE_URL;

// ==========================================
// 2. MANAJEMEN TOKEN JWT
// ==========================================
function ambilToken() {
    return localStorage.getItem("token") || localStorage.getItem("access_token");
}

function simpanToken(token) {
    localStorage.setItem("token", token);
    localStorage.setItem("access_token", token);
}

function hapusToken() {
    localStorage.removeItem("token");
    localStorage.removeItem("access_token");
    localStorage.removeItem("data_user");
    localStorage.removeItem("nama_user");
}

function redirectKeLogin() {
    const path = window.location.pathname;
    const diSubfolder =
        path.includes("/keudai_cikgu/") ||
        path.includes("/butik_CJDW/") ||
        path.includes("/admin/") ||
        path.includes("/pages/");

    window.location.href = diSubfolder ? "../pages/login.html" : "pages/login.html";
}

// ==========================================
// 3. HELPER REQUEST FETCH KE FASTAPI
// ==========================================
async function fetchAPI(endpoint, options = {}) {
    const url = endpoint.startsWith("http") ? endpoint : `${API_BASE_URL}${endpoint}`;
    const token = ambilToken();
    const isFormData = options.body instanceof FormData;

    const headers = {
        ...(isFormData ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
    };

    const response = await fetch(url, {
        ...options,
        headers,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        if (response.status === 401 && token) {
            hapusToken();
        }
        throw new Error(data.detail || data.pesan || `Error ${response.status}`);
    }

    return data;
}

// ==========================================
// 4. FORMATTER RUPIAH & URL GAMBAR PRODUK
// ==========================================
function formatRupiah(angka) {
    const nominal = Number(angka) || 0;
    return "Rp " + nominal.toLocaleString("id-ID");
}

function getGambarUrl(imageUrl) {
    if (!imageUrl) {
        return "https://placehold.co/400x400?text=Toko+Cikgu";
    }
    // Jika gambar berupa link URL eksternal (dari input Admin baru)
    if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://") || imageUrl.startsWith("data:")) {
        return imageUrl;
    }

    // Ambil nama file saja (misal dari "/static/images/4_orv wpp.png" -> "4_orv wpp.png")
    const namaFile = imageUrl.split("/").pop();
    const path = window.location.pathname;
    const diSubfolder =
        path.includes("/keudai_cikgu/") ||
        path.includes("/butik_CJDW/") ||
        path.includes("/admin/") ||
        path.includes("/pages/");

    return diSubfolder ? `../images/${namaFile}` : `images/${namaFile}`;
}