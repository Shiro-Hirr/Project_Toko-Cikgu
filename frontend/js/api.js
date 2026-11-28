const API_BASE_URL =
    window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost"
        ? "http://127.0.0.1:8000"
        : "https://projek-pkk-k0r6cs6eq-hirz2.vercel.app/"; // Ganti dengan URL Render milikmu

// ==========================================
// 1. MANAJEMEN TOKEN JWT (LOCAL STORAGE)
// ==========================================
function simpanToken(token) {
    localStorage.setItem("token", token);
}

function ambilToken() {
    return localStorage.getItem("token");
}

function hapusToken() {
    localStorage.removeItem("token");
}

function redirectKeLogin() {
    hapusToken();
    const path = window.location.pathname;
    const diSubFolder = ["/pages/", "/admin/", "/butik_CJDW/", "/keudai_cikgu/"].some(
        (folder) => path.includes(folder)
    );
    window.location.href = diSubFolder ? "../pages/login.html" : "pages/login.html";
}

// ==========================================
// 2. FUNGSI UTAMA JEMBATAN API (FETCH WRAPPER)
// ==========================================
async function fetchAPI(endpoint, options = {}) {
    const token = ambilToken();
    const headers = options.headers || {};

    // Jika body BUKAN FormData (upload foto), otomatis set format ke JSON
    if (!(options.body instanceof FormData)) {
        headers["Content-Type"] = "application/json";
    }

    // Jika user sudah login, otomatis tempelkan tiket JWT ke header
    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }

    const config = {
        ...options,
        headers: headers,
    };

    try {
        const response = await fetch(`${BASE_URL}${endpoint}`, config);
        const data = await response.json();

        // Jika token kedaluwarsa atau tidak valid (Error 401), tendang ke halaman login
        if (response.status === 401 && !endpoint.includes("/login")) {
            alert("Sesi login Anda habis. Silakan login kembali.");
            redirectKeLogin();
            return null;
        }

        // Tangkap pesan error dari FastAPI (HTTPException detail)
        if (!response.ok) {
            throw new Error(data.detail || "Terjadi kesalahan pada server");
        }

        return data;
    } catch (error) {
        console.error("API Error:", error.message);
        throw error;
    }
}

// ==========================================
// 3. HELPER TAMPILAN E-COMMERCE
// ==========================================
function getGambarUrl(pathGambar) {
    // Jika kolom gambar kosong/NULL, pakai gambar bawaan (SVG lokal, anti gagal muat)
    if (!pathGambar) {
        return "data:image/svg+xml;charset=UTF-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300' viewBox='0 0 300 300'%3E%3Crect fill='%23E5E7EB' width='300' height='300'/%3E%3Ctext fill='%236B7280' font-family='sans-serif' font-size='18' dy='10.5' font-weight='bold' x='50%25' y='50%25' text-anchor='middle'%3ETanpa Foto%3C/text%3E%3C/svg%3E";
    }

    // Jika sudah berupa URL lengkap (http/https), kembalikan langsung
    if (pathGambar.startsWith("http")) {
        return pathGambar;
    }

    // Pastikan selalu diawali tanda '/' sebelum digabung dengan BASE_URL
    const pathRapi = pathGambar.startsWith("/") ? pathGambar : `/${pathGambar}`;
    return `${BASE_URL}${pathRapi}`;
}

function formatRupiah(angka) {
    return new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        minimumFractionDigits: 0,
    }).format(angka);
}