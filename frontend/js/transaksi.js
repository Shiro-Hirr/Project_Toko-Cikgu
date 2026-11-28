// ==========================================
// KONFIGURASI TEMA & ARAH HALAMAN
// ==========================================
const isCJDW = window.location.pathname.includes("CJDW");
const halamanDataPembeli = isCJDW ? "dataPembeliCJDW.html" : "dataPembeli_keudai.html";
const halamanCheckout = isCJDW ? "checkoutCJDW.html" : "checkout_keudai.html";
const halamanQRIS = isCJDW ? "qrisCJDW.html" : "qrisKeudai.html";
const halamanKatalog = isCJDW ? "CJDW.html" : "keudai.html";

if (!ambilToken()) {
    alert("Silakan Sign In terlebih dahulu.");
    redirectKeLogin();
}

// ==========================================
// BAGIAN 1: FORM ISI DATA PEMBELI
// ==========================================
const formDataPembeli = document.getElementById("form-data-pembeli");

if (formDataPembeli) {
    const inputEmail = document.getElementById("email");
    const inputNama = document.getElementById("nama");
    const inputTelpon = document.getElementById("telpon");
    const inputAlamat = document.getElementById("alamat");
    const inputMetode = document.getElementById("metode");

    inputEmail.value = "";
    inputNama.value = "";
    inputTelpon.value = "";
    inputAlamat.value = "";

    const statusEmailEl = document.createElement("small");
    statusEmailEl.style.display = "block";
    statusEmailEl.style.marginLeft = "14px";
    statusEmailEl.style.marginTop = "4px";
    statusEmailEl.style.fontSize = "12px";
    statusEmailEl.style.fontWeight = "600";
    inputEmail.parentNode.appendChild(statusEmailEl);

    let emailTerakhirDicek = "";
    let jedaCekEmail;
    let profilDbSudahLengkap = false;

    async function cekDanIsiOtomatisByEmail() {
        const emailKetik = inputEmail.value.trim();

        if (!emailKetik || !emailKetik.includes("@") || !emailKetik.includes(".")) {
            statusEmailEl.textContent = "";
            return;
        }
        if (emailKetik === emailTerakhirDicek) return;
        emailTerakhirDicek = emailKetik;

        statusEmailEl.style.color = "#6B7280";
        statusEmailEl.textContent = "Memeriksa data email...";

        try {
            const hasil = await fetchAPI(
                `/api/users/cek-email?email=${encodeURIComponent(emailKetik)}`
            );

            if (hasil.ditemukan && hasil.data) {
                inputNama.value = hasil.data.nama || "";
                inputTelpon.value = hasil.data.no_telp || "";
                inputAlamat.value = hasil.data.alamat || "";

                profilDbSudahLengkap = Boolean(hasil.data.no_telp && hasil.data.alamat);

                statusEmailEl.style.color = isCJDW ? "#6B5B82" : "#2E7D32";
                statusEmailEl.textContent = profilDbSudahLengkap
                    ? "✓ Email terdaftar, data otomatis terisi."
                    : "✓ Email terdaftar. Lengkapi No. Telp & Alamat untuk disimpan pada pembelian pertama.";
            } else {
                profilDbSudahLengkap = false;
                statusEmailEl.style.color = "#B45309";
                statusEmailEl.textContent = "Email belum terdaftar di database, silakan lengkapi data.";
            }
        } catch (error) {
            statusEmailEl.textContent = "";
        }
    }

    inputEmail.addEventListener("input", () => {
        clearTimeout(jedaCekEmail);
        jedaCekEmail = setTimeout(cekDanIsiOtomatisByEmail, 500);
    });
    inputEmail.addEventListener("blur", cekDanIsiOtomatisByEmail);

    formDataPembeli.addEventListener("submit", async function (event) {
        event.preventDefault();

        const dataPembeli = {
            email: inputEmail.value.trim(),
            nama: inputNama.value.trim(),
            telpon: inputTelpon.value.trim(),
            alamat: inputAlamat.value.trim(),
            metode: inputMetode.value.trim() || "QRIS",
        };

        if (!profilDbSudahLengkap) {
            try {
                await fetchAPI("/api/users/profil", {
                    method: "PUT",
                    body: JSON.stringify({
                        nama: dataPembeli.nama,
                        no_telp: dataPembeli.telpon,
                        alamat: dataPembeli.alamat,
                        edit_profil: false,
                    }),
                });
            } catch (e) {
                console.warn("Info profil tidak tersimpan ke DB:", e.message);
            }
        }

        localStorage.setItem("data_pembeli", JSON.stringify(dataPembeli));
        window.location.href = halamanCheckout;
    });
}

// ==========================================
// BAGIAN 2: HALAMAN CHECKOUT (SELEKTIF + KERANJANG OPSIONAL)
// ==========================================
const boxAlamat = document.getElementById("checkout-address");
const listKeranjangEl = document.getElementById("checkout-items-list");
const totalHargaEl = document.getElementById("checkout-total");
const btnBayarSekarang = document.getElementById("btn-bayar-sekarang");

let itemsCheckoutAktif = []; // Produk yang dipilih untuk di-checkout sekarang
let itemsKeranjangDb = [];   // Semua produk yang tersimpan di tabel keranjang DB
let totalBelanjaAktif = 0;

function muatAlamatCheckout() {
    if (!boxAlamat) return;

    const dataPembeli = JSON.parse(localStorage.getItem("data_pembeli") || "null");

    if (!dataPembeli) {
        const warnaTombol = isCJDW ? "#6B5B82" : "#3E6652";
        boxAlamat.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;">
                <span>Data penerima & alamat pengiriman belum diisi.</span>
                <a href="${halamanDataPembeli}" 
                   style="background: ${warnaTombol}; color: #FAF9EE; padding: 6px 16px; border-radius: 20px; font-size: 13px; font-weight: 700;">
                    Isi Data Penerima
                </a>
            </div>
        `;
        return;
    }

    boxAlamat.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px;">
            <div>
                <strong>${dataPembeli.nama}</strong><br>
                ${dataPembeli.telpon} (${dataPembeli.email})<br>
                ${dataPembeli.alamat}<br>
                <strong>${dataPembeli.metode}</strong>
            </div>
            <a href="${halamanDataPembeli}" style="font-size: 12px; font-weight: 700; text-decoration: underline; white-space: nowrap;">
                Ubah Data
            </a>
        </div>
    `;
}

// Helper render satu item di dalam Box Checkout
function renderItemDalamBox(item, isStoreCJDW) {
    const fotoUrl = getGambarUrl(item.image_url);
    const hargaSatuan = item.harga || 0;
    const t = getTemaBox(isStoreCJDW);

    return `
        <div style="display: flex; align-items: center; gap: 16px; margin-bottom: 14px; padding-bottom: 14px; border-bottom: 1.5px dashed rgba(0,0,0,0.14);">
            <div style="width: 86px; height: 86px; border-radius: 16px; background-color: ${t.thumbBg}; border: 2px solid ${t.borderColor}; overflow: hidden; flex-shrink: 0;">
                <img src="${fotoUrl}" alt="${item.nama_produk}" style="width: 100%; height: 100%; object-fit: cover; display: block;">
            </div>
            <div style="flex: 1; min-width: 0;">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
                    <h3 style="font-family: 'Fredoka', sans-serif; font-size: 20px; color: ${t.textDark}; margin: 0;">
                        ${item.nama_produk}
                    </h3>
                    <button type="button" onclick="keluarkanDariCheckout(${item.id_produk})" 
                            title="Hapus dari daftar checkout"
                            style="background: #FEE2E2; color: #DC2626; border: 1px solid #FCA5A5; border-radius: 12px; padding: 4px 10px; font-size: 12px; font-weight: 700; cursor: pointer;">
                        Hapus
                    </button>
                </div>
                <p style="font-weight: 700; font-size: 16px; color: ${t.primary}; margin: 4px 0 8px;">
                    ${formatRupiah(hargaSatuan)}
                </p>
                <div style="display: inline-flex; align-items: center; gap: 8px; background-color: ${t.pillBg}; color: ${t.textDark}; padding: 5px 14px; border-radius: 999px; font-size: 13px; font-weight: 700;">
                    <span>Jumlah</span>
                    <span style="cursor: pointer; padding: 0 6px; font-size: 16px;" 
                          onclick="ubahQtyCheckout(${item.id_produk}, -1)">-</span>
                    <input type="number" min="1" value="${item.jumlah}" 
                           onchange="setQtyCheckout(${item.id_produk}, this.value)"
                           style="width: 48px; text-align: center; border: 1.5px solid ${t.borderColor}; border-radius: 10px; background: #FFFFFF; color: ${t.textDark}; font-family: inherit; font-weight: 700; font-size: 13px; padding: 2px 4px; outline: none;">
                    <span style="cursor: pointer; padding: 0 6px; font-size: 16px;" 
                          onclick="ubahQtyCheckout(${item.id_produk}, 1)">+</span>
                </div>
            </div>
        </div>
    `;
}

// Helper render Box Toko (Hijau Keudai / Ungu CJDW)
function renderBoxToko(judulToko, itemsToko, isStoreCJDW) {
    if (itemsToko.length === 0) return "";

    const subtotalToko = itemsToko.reduce((sum, i) => sum + i.harga * i.jumlah, 0);
    const borderColor = isStoreCJDW ? "#6B5B82" : "#3E6652";
    const headerBg = isStoreCJDW ? "#6B5B82" : "#3E6652";
    const cardBg = isStoreCJDW ? "#F5F2F9" : "#F1F8F5";
    const textColor = isStoreCJDW ? "#3E334E" : "#3E6652";

    const listHTML = itemsToko.map((item) => renderItemDalamBox(item, isStoreCJDW)).join("");

    return `
        <section style="border: 2.5px solid ${borderColor}; border-radius: 22px; background-color: ${cardBg}; margin-bottom: 22px; overflow: hidden; box-shadow: 0 4px 10px rgba(0,0,0,0.06);">
            <div style="background-color: ${headerBg}; color: #FAF9EE; padding: 10px 20px; display: flex; justify-content: space-between; align-items: center;">
                <span style="font-family: 'Fredoka', sans-serif; font-size: 18px; font-weight: 700;">
                    ${judulToko}
                </span>
                <span style="font-size: 13px; font-weight: 600;">
                    ${itemsToko.length} Produk Dipilih
                </span>
            </div>
            <div style="padding: 18px 20px 6px;">
                ${listHTML}
                <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0 12px; color: ${textColor}; font-weight: 700; font-size: 15px;">
                    <span>Subtotal ${judulToko}</span>
                    <span>${formatRupiah(subtotalToko)}</span>
                </div>
            </div>
        </section>
    `;
}

// Render ulang tampilan Checkout & Daftar Keranjang Opsional
function renderTampilanCheckout() {
    if (!listKeranjangEl) return;

    // 1. Render Produk yang Dipilih untuk Checkout
    let htmlCheckout = "";
    if (itemsCheckoutAktif.length === 0) {
        htmlCheckout = `
            <div style="background: #FFFBEB; border: 1.5px dashed #F59E0B; border-radius: 16px; padding: 18px; text-align: center; margin-bottom: 20px;">
                <p style="font-weight: 600; color: #92400E; margin-bottom: 6px;">Belum ada produk yang dipilih untuk di-checkout.</p>
                <p style="font-size: 13px; color: #78350F;">Pilih produk dari keranjang di bawah atau <a href="${halamanKatalog}" style="text-decoration: underline; font-weight: 700;">kembali ke katalog</a>.</p>
            </div>
        `;
    } else {
        const itemsKeudai = itemsCheckoutAktif.filter((i) => i.kategori !== "CJDW");
        const itemsCJDW = itemsCheckoutAktif.filter((i) => i.kategori === "CJDW");

        const boxKeudai = renderBoxToko("Keudai Cikgu", itemsKeudai, false);
        const boxCJDW = renderBoxToko("Butik CJDW", itemsCJDW, true);

        htmlCheckout = isCJDW ? boxCJDW + boxKeudai : boxKeudai + boxCJDW;
    }

    // 2. Render Produk Lain di Keranjang (yang belum masuk ke daftar checkout)
    const itemKeranjangLain = itemsKeranjangDb.filter(
        (k) => !itemsCheckoutAktif.some((c) => c.id_produk === k.id_produk)
    );

    let htmlKeranjangOpsional = "";
    if (itemKeranjangLain.length > 0) {
        const listLainHTML = itemKeranjangLain
            .map((k) => {
                const fotoUrl = getGambarUrl(k.image_url);
                const hargaSatuan = k.harga || Math.round(k.subtotal / k.jumlah);
                const badgeToko = k.kategori === "CJDW" ? "Butik CJDW" : "Keudai Cikgu";
                const badgeColor = k.kategori === "CJDW" ? "#6B5B82" : "#3E6652";

                return `
                    <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px; background: #FFFFFF; border-radius: 14px; border: 1px solid #E5E7EB; margin-bottom: 10px; flex-wrap: wrap;">
                        <div style="display: flex; align-items: center; gap: 12px;">
                            <img src="${fotoUrl}" alt="${k.nama_produk}" style="width: 52px; height: 52px; border-radius: 10px; object-fit: cover;">
                            <div>
                                <span style="font-size: 10px; font-weight: 700; color: #fff; background: ${badgeColor}; padding: 2px 8px; border-radius: 8px;">${badgeToko}</span>
                                <div style="font-weight: 700; font-size: 15px; margin-top: 2px;">${k.nama_produk} (${k.jumlah}x)</div>
                                <div style="font-size: 13px; font-weight: 600; color: #555;">${formatRupiah(hargaSatuan * k.jumlah)}</div>
                            </div>
                        </div>
                        <div style="display: flex; gap: 8px;">
                            <button type="button" onclick="masukkanKeCheckout(${k.id_produk})"
                                    style="background: ${badgeColor}; color: #FAF9EE; border: none; border-radius: 16px; padding: 7px 14px; font-size: 12px; font-weight: 700; cursor: pointer;">
                                + Ikutkan Checkout
                            </button>
                            <button type="button" onclick="hapusDariKeranjangDb(${k.id_keranjang})"
                                    style="background: #FEE2E2; color: #DC2626; border: none; border-radius: 16px; padding: 7px 12px; font-size: 12px; font-weight: 700; cursor: pointer;">
                                Hapus
                            </button>
                        </div>
                    </div>
                `;
            })
            .join("");

        htmlKeranjangOpsional = `
            <div style="margin-top: 28px; padding: 18px; background: rgba(255,255,255,0.65); border-radius: 20px; border: 1.5px solid #D1D5DB;">
                <h4 style="font-family: 'Fredoka', sans-serif; font-size: 18px; margin-bottom: 12px;">
                    🛒 Produk Lain di Keranjangmu (${itemKeranjangLain.length})
                </h4>
                ${listLainHTML}
            </div>
        `;
    }

    listKeranjangEl.innerHTML = htmlCheckout + htmlKeranjangOpsional;

    // 3. Hitung ulang total harga khusus produk yang akan di-checkout
    totalBelanjaAktif = itemsCheckoutAktif.reduce((sum, i) => sum + i.harga * i.jumlah, 0);
    totalHargaEl.textContent = `Total: ${formatRupiah(totalBelanjaAktif)}`;

    if (btnBayarSekarang) {
        const kosong = itemsCheckoutAktif.length === 0;
        btnBayarSekarang.disabled = kosong;
        btnBayarSekarang.style.opacity = kosong ? "0.5" : "1";
        btnBayarSekarang.style.cursor = kosong ? "not-allowed" : "pointer";
    }
}

// ==========================================
// AKSI INTERAKTIF DI HALAMAN CHECKOUT
// ==========================================
function simpanStateCheckout() {
    localStorage.setItem("checkout_terpilih", JSON.stringify(itemsCheckoutAktif));
    renderTampilanCheckout();
}

function ubahQtyCheckout(idProduk, perubahan) {
    const idx = itemsCheckoutAktif.findIndex((i) => i.id_produk === idProduk);
    if (idx === -1) return;

    const jumlahBaru = itemsCheckoutAktif[idx].jumlah + perubahan;
    if (jumlahBaru <= 0) {
        keluarkanDariCheckout(idProduk);
        return;
    }

    itemsCheckoutAktif[idx].jumlah = jumlahBaru;
    simpanStateCheckout();
}

function setQtyCheckout(idProduk, nilaiBaru) {
    const idx = itemsCheckoutAktif.findIndex((i) => i.id_produk === idProduk);
    if (idx === -1) return;

    const jumlahBaru = parseInt(nilaiBaru, 10);

    if (isNaN(jumlahBaru) || jumlahBaru < 1) {
        if (jumlahBaru === 0) {
            keluarkanDariCheckout(idProduk);
        }
        renderTampilanCheckout();
        return;
    }

    itemsCheckoutAktif[idx].jumlah = jumlahBaru;
    simpanStateCheckout();
}

function keluarkanDariCheckout(idProduk) {
    if (!confirm("Keluarkan produk ini dari daftar checkout?")) return;
    itemsCheckoutAktif = itemsCheckoutAktif.filter((i) => i.id_produk !== idProduk);
    simpanStateCheckout();
}

function masukkanKeCheckout(idProduk) {
    const itemDariDb = itemsKeranjangDb.find((k) => k.id_produk === idProduk);
    if (!itemDariDb) return;

    const hargaSatuan = itemDariDb.harga || Math.round(itemDariDb.subtotal / itemDariDb.jumlah);
    itemsCheckoutAktif.push({
        id_produk: itemDariDb.id_produk,
        nama_produk: itemDariDb.nama_produk,
        kategori: itemDariDb.kategori,
        harga: hargaSatuan,
        image_url: itemDariDb.image_url,
        jumlah: itemDariDb.jumlah,
    });

    simpanStateCheckout();
}

async function hapusDariKeranjangDb(idKeranjang) {
    if (!confirm("Hapus produk ini secara permanen dari keranjang?")) return;
    try {
        await fetchAPI(`/api/keranjang/${idKeranjang}`, { method: "DELETE" });
        await initHalamanCheckout();
    } catch (error) {
        alert("Gagal menghapus dari keranjang: " + error.message);
    }
}

async function initHalamanCheckout() {
    if (!boxAlamat || !listKeranjangEl) return;

    muatAlamatCheckout();

    try {
        const hasil = await fetchAPI("/api/keranjang");
        itemsKeranjangDb = hasil.data || [];
    } catch (error) {
        itemsKeranjangDb = [];
    }

    // Cek apakah user datang dari tombol "Beli Sekarang" (ada checkout_terpilih)
    const tersimpan = JSON.parse(localStorage.getItem("checkout_terpilih") || "null");

    if (tersimpan !== null) {
        itemsCheckoutAktif = tersimpan;
    } else {
        // Jika user masuk langsung lewat ikon Keranjang (🛒) di header katalog, muat semua isi keranjang
        itemsCheckoutAktif = itemsKeranjangDb.map((k) => ({
            id_produk: k.id_produk,
            nama_produk: k.nama_produk,
            kategori: k.kategori,
            harga: k.harga || Math.round(k.subtotal / k.jumlah),
            image_url: k.image_url,
            jumlah: k.jumlah,
        }));
    }

    renderTampilanCheckout();
}

// ==========================================
// EKSEKUSI BAYAR SEKARANG (POST /api/checkout)
// ==========================================
if (btnBayarSekarang) {
    btnBayarSekarang.addEventListener("click", async function () {
        if (itemsCheckoutAktif.length === 0) return;

        const dataPembeli = JSON.parse(localStorage.getItem("data_pembeli") || "null");
        if (!dataPembeli) {
            alert("Silakan isi data penerima & alamat pengiriman terlebih dahulu.");
            window.location.href = halamanDataPembeli;
            return;
        }

        btnBayarSekarang.textContent = "Memproses...";
        btnBayarSekarang.disabled = true;

        try {
            const alamatLengkap = `${dataPembeli.nama} (${dataPembeli.telpon}) - ${dataPembeli.alamat}`;

            const hasilCheckout = await fetchAPI("/api/checkout", {
                method: "POST",
                body: JSON.stringify({
                    ongkir: 0,
                    diskon: 0,
                    metode: dataPembeli.metode || "QRIS",
                    alamat: alamatLengkap,
                    items: itemsCheckoutAktif.map((i) => ({
                        id_produk: i.id_produk,
                        jumlah: i.jumlah,
                    })),
                }),
            });

            // Bersihkan daftar checkout sementara setelah berhasil dibuatkan nomor pesanan
            localStorage.removeItem("checkout_terpilih");

            localStorage.setItem(
                "transaksi_terakhir",
                JSON.stringify({
                    no_pesanan: hasilCheckout.no_pesanan || null,
                    total_akhir: hasilCheckout.total_akhir || totalBelanjaAktif,
                    pembeli: dataPembeli,
                })
            );

            window.location.href = halamanQRIS;
        } catch (error) {
            alert("Checkout gagal: " + error.message);
            btnBayarSekarang.textContent = "Bayar Sekarang";
            btnBayarSekarang.disabled = false;
        }
    });
}

// Reset checkout_terpilih saat user membuka ikon keranjang di katalog
if (document.getElementById("cart-badge")) {
    const linkKeranjang = document.querySelector('a[href*="checkout"]');
    if (linkKeranjang) {
        linkKeranjang.addEventListener("click", () => {
            localStorage.removeItem("checkout_terpilih");
        });
    }
}

initHalamanCheckout();