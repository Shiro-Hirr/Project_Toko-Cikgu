// ==========================================
// KONFIGURASI TEMA & ARAH HALAMAN
// ==========================================
const isCJDW = window.location.pathname.includes("CJDW") || window.location.pathname.includes("CDJW");
const halamanSukses = isCJDW ? "sudahTfCJDW.html" : "sudahTfKeudai.html";
const halamanKatalog = isCJDW ? "CJDW.html" : "keudai.html";

if (!ambilToken()) {
    alert("Silakan Sign In terlebih dahulu.");
    redirectKeLogin();
}

// Helper mengambil pesanan aktif (dari localStorage atau fallback pesanan terbaru di database)
async function ambilPesananAktif() {
    const tersimpan = JSON.parse(localStorage.getItem("transaksi_terakhir") || "null");
    const hasil = await fetchAPI("/api/pesanan");
    const daftarPesanan = hasil.data || [];

    if (daftarPesanan.length === 0) return null;

    if (tersimpan && tersimpan.no_pesanan) {
        const cocok = daftarPesanan.find((p) => p.no_pesanan === tersimpan.no_pesanan);
        if (cocok) return cocok;
    }

    // Fallback ke transaksi paling baru (ORDER BY id DESC)
    return daftarPesanan[0];
}

// ==========================================
// 1. HALAMAN QRIS (PUT /api/pesanan/{no_pesanan}/bayar)
// ==========================================
const infoPesananQris = document.getElementById("qris-info-pesanan");
const totalBayarQris = document.getElementById("qris-total-bayar");
const btnSubmitBayar = document.getElementById("btn-submit-bayar");
const boxQris = document.getElementById("btn-konfirmasi-qris");

if (infoPesananQris && btnSubmitBayar) {
    let noPesananAktif = null;

    (async function initHalamanQRIS() {
        try {
            const pesanan = await ambilPesananAktif();
            if (!pesanan) {
                alert("Tidak ada pesanan aktif ditemukan.");
                window.location.href = halamanKatalog;
                return;
            }

            noPesananAktif = pesanan.no_pesanan;
            infoPesananQris.textContent = `No. Pesanan: ${pesanan.no_pesanan}`;
            totalBayarQris.textContent = `Total: ${formatRupiah(pesanan.total_akhir)}`;

            if (pesanan.status_pembayaran === "Lunas") {
                btnSubmitBayar.textContent = "Pesanan Sudah Lunas (Lihat Hasil)";
            }
        } catch (error) {
            infoPesananQris.textContent = "Gagal memuat info tagihan.";
        }
    })();

    async function prosesKonfirmasiBayar() {
        if (!noPesananAktif) return;

        btnSubmitBayar.textContent = "Memverifikasi...";
        btnSubmitBayar.disabled = true;

        try {
            await fetchAPI(`/api/pesanan/${noPesananAktif}/bayar`, {
                method: "PUT",
            });

            window.location.href = halamanSukses;
        } catch (error) {
            alert("Gagal konfirmasi pembayaran: " + error.message);
            btnSubmitBayar.textContent = "Konfirmasi Sudah Transfer";
            btnSubmitBayar.disabled = false;
        }
    }

    btnSubmitBayar.addEventListener("click", prosesKonfirmasiBayar);
    if (boxQris) {
        boxQris.addEventListener("click", prosesKonfirmasiBayar);
    }
}

// ==========================================
// 2. HALAMAN PEMBAYARAN BERHASIL (sudahTf)
// ==========================================
const suksesNoPesananEl = document.getElementById("sukses-no-pesanan");
const suksesMetodeEl = document.getElementById("sukses-metode");

if (suksesNoPesananEl) {
    (async function initHalamanSukses() {
        try {
            const pesanan = await ambilPesananAktif();
            if (pesanan) {
                suksesNoPesananEl.textContent = pesanan.no_pesanan;
                if (suksesMetodeEl) suksesMetodeEl.textContent = pesanan.metode_bayar || "QRIS";
            }
        } catch (error) {
            console.error("Gagal memuat info sukses:", error.message);
        }
    })();
}

// ==========================================
// 3. HALAMAN STRUK TRANSAKSI (GET /api/pesanan)
// ==========================================
const strukNoPesananEl = document.getElementById("struk-no-pesanan");
const strukRincianTable = document.getElementById("struk-rincian-table");

if (strukNoPesananEl && strukRincianTable) {
    (async function initHalamanStruk() {
        try {
            const pesanan = await ambilPesananAktif();
            if (!pesanan) {
                strukRincianTable.innerHTML = `<tr><td colspan="3">Data transaksi tidak ditemukan.</td></tr>`;
                return;
            }

            // Format tanggal dari database jika ada, atau gunakan waktu saat ini
            const waktuMentah = pesanan.tanggal || pesanan.created_at || new Date();
            const tanggalFormat = new Date(waktuMentah).toLocaleString("id-ID", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
            });

            document.getElementById("struk-no-pesanan").textContent = pesanan.no_pesanan;
            document.getElementById("struk-tanggal").textContent = `${tanggalFormat} WIB`;
            document.getElementById("struk-metode").textContent = pesanan.metode_bayar || "QRIS";
            document.getElementById("struk-status").textContent = pesanan.status_pembayaran || "Lunas";
            document.getElementById("struk-alamat").textContent = pesanan.alamat_kirim || "-";

            // Render baris item produk dari nested JSON detail_barang
            const daftarBarang = pesanan.detail_barang || [];
            const barisProdukHTML = daftarBarang
                .map(
                    (item) => `
                    <tr>
                        <td>${item.kuantitas}x ${item.nama_produk}</td>
                        <td>:</td>
                        <td style="text-align: right;">${formatRupiah(item.harga)}</td>
                    </tr>
                `
                )
                .join("");

            strukRincianTable.innerHTML = `
                <tr><td colspan="3"><strong>RINCIAN BELANJA :</strong></td></tr>
                ${barisProdukHTML}
                <tr><td>Subtotal</td><td>:</td><td style="text-align: right;">${formatRupiah(pesanan.total_harga)}</td></tr>
                <tr><td>Ongkos Kirim</td><td>:</td><td style="text-align: right;">${formatRupiah(pesanan.ongkir)}</td></tr>
                <tr><td><strong>Total Bayar</strong></td><td>:</td><td style="text-align: right;"><strong>${formatRupiah(pesanan.total_akhir)}</strong></td></tr>
            `;
        } catch (error) {
            strukRincianTable.innerHTML = `<tr><td colspan="3" style="color: red;">Gagal memuat struk: ${error.message}</td></tr>`;
        }
    })();
}