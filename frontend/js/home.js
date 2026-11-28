// ==========================================
// 1. HELPER BACA & VALIDASI TOKEN JWT
// ==========================================
function ambilDataUserLogin() {
    const token = ambilToken();
    if (!token) return null;

    try {
        const payload = JSON.parse(atob(token.split(".")[1]));

        if (payload.exp && payload.exp * 1000 < Date.now()) {
            bersihkanSesiLogin();
            return null;
        }

        return payload;
    } catch (error) {
        bersihkanSesiLogin();
        return null;
    }
}

function bersihkanSesiLogin() {
    localStorage.removeItem("token");
    localStorage.removeItem("access_token");
    localStorage.removeItem("data_pembeli");
    localStorage.removeItem("transaksi_terakhir");
}

function logoutAkun() {
    if (!confirm("Yakin ingin keluar dari akun ini?")) return;
    bersihkanSesiLogin();
    alert("Anda telah berhasil Logout.");
    window.location.reload();
}

// ==========================================
// 2. RENDER NAVIGASI STATUS AKUN DI HEADER
// ==========================================
function renderNavigasiAkun() {
    const container =
        document.getElementById("auth-nav-container") ||
        document.querySelector(".auth-nav-container");

    if (!container) return;

    const user = ambilDataUserLogin();

    // KONDISI A: PENGUNJUNG BELUM LOGIN
    if (!user) {
        container.innerHTML = `
            <a href="pages/login.html" class="nav-btn nav-btn-cream">Sign In</a>
            <a href="pages/buat_akun.html" class="nav-btn nav-btn-yellow">Sign Up</a>
        `;
        return;
    }

    // KONDISI B: SUDAH LOGIN (ADMIN / PEMBELI)
    const isAdmin = user.role === "admin";
    const labelRole = isAdmin ? "Admin" : "Pembeli";

    const tombolUtama = isAdmin
        ? `<a href="admin/produk.html" class="nav-btn nav-btn-purple">Dashboard Admin</a>`
        : `<button type="button" onclick="bukaModalRiwayatPesanan()" class="nav-btn nav-btn-yellow">Pesanan Saya</button>`;

    container.innerHTML = `
        <div class="nav-user-pill">
            <span>👤 ${user.sub}</span>
            <span class="nav-role-badge">${labelRole}</span>
        </div>
        ${tombolUtama}
        <button type="button" onclick="logoutAkun()" class="nav-btn nav-btn-danger">Logout</button>
    `;
}

// ==========================================
// 3. MODAL RIWAYAT PESANAN PEMBELI (GET /api/pesanan)
// ==========================================
async function bukaModalRiwayatPesanan() {
    const modalLama = document.getElementById("modal-riwayat-pesanan");
    if (modalLama) modalLama.remove();

    const modal = document.createElement("div");
    modal.id = "modal-riwayat-pesanan";
    Object.assign(modal.style, {
        position: "fixed",
        inset: "0",
        backgroundColor: "rgba(0, 0, 0, 0.55)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: "1000",
        padding: "16px",
    });

    modal.innerHTML = `
        <div style="background: #FAF9EE; border-radius: 22px; padding: 24px; width: 100%; max-width: 540px; max-height: 80vh; overflow-y: auto; box-shadow: 0 12px 30px rgba(0,0,0,0.25); color: #2B2B2B;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
                <h3 style="font-family: 'Fredoka', sans-serif; font-size: 22px; color: #3E6652;">Riwayat Pesanan Saya</h3>
                <button type="button" onclick="document.getElementById('modal-riwayat-pesanan').remove()" 
                        style="background: #E5E7EB; border: none; width: 32px; height: 32px; border-radius: 50%; font-weight: 700; cursor: pointer;">
                    ✕
                </button>
            </div>
            <div id="isi-riwayat-pesanan">Memuat daftar pesanan...</div>
        </div>
    `;
    document.body.appendChild(modal);

    const wadahIsi = document.getElementById("isi-riwayat-pesanan");

    try {
        const hasil = await fetchAPI("/api/pesanan");
        const daftar = hasil.data || [];

        if (daftar.length === 0) {
            wadahIsi.innerHTML = `<p style="text-align: center; padding: 20px 0; color: #666;">Belum ada riwayat transaksi.</p>`;
            return;
        }

        wadahIsi.innerHTML = daftar
            .map((trx) => {
                const isLunas = trx.status_pembayaran === "Lunas";
                const warnaStatus = isLunas ? "#3E6652" : "#B45309";
                const rincian = (trx.detail_barang || [])
                    .map((b) => `${b.kuantitas}x ${b.nama_produk}`)
                    .join(", ");

                return `
                    <div style="background: #FFFFFF; border-radius: 16px; padding: 14px 16px; margin-bottom: 12px; border: 1px solid #E5E7EB;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                            <strong style="font-size: 14px;">${trx.no_pesanan}</strong>
                            <span style="font-size: 12px; font-weight: 700; color: ${warnaStatus};">
                                ${trx.status_pembayaran}
                            </span>
                        </div>
                        <p style="font-size: 13px; color: #555; margin: 4px 0;">${rincian || "-"}</p>
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 8px; font-size: 13px;">
                            <strong>Total: ${formatRupiah(trx.total_akhir)}</strong>
                            ${
                                !isLunas
                                    ? `<a href="keudai_cikgu/qrisKeudai.html" style="color: #B45309; font-weight: 700; text-decoration: underline;">Lanjut Bayar</a>`
                                    : `<span style="color: #3E6652; font-weight: 600;">✓ Selesai</span>`
                            }
                        </div>
                    </div>
                `;
            })
            .join("");
    } catch (error) {
        wadahIsi.innerHTML = `<p style="color: red;">Gagal memuat riwayat: ${error.message}</p>`;
    }
}

renderNavigasiAkun();