// ==========================================
// KONFIGURASI TEMA & STATE KATALOG
// ==========================================
const wadahProduk = document.getElementById("katalog-produk");
const wadahBanner = document.getElementById("banner-best-products");
const wadahPromo = document.getElementById("promo-new-product");
const inputSearch = document.getElementById("input-search");
const wadahPagination = document.getElementById("pagination-container");

const kategoriAktif = wadahProduk
    ? wadahProduk.dataset.kategori
    : window.location.pathname.includes("CJDW")
    ? "CJDW"
    : "Keudai";

const isCJDW = kategoriAktif === "CJDW";
const tema = {
    cardClass: isCJDW ? "product-card-purple" : "product-card-green",
    infoClass: isCJDW ? "product-info-purple" : "product-info-green",
    miniCardClass: isCJDW ? "mini-card mini-card-purple" : "mini-card mini-card-green",
    miniFooterClass: isCJDW ? "mini-card-footer-purple" : "mini-card-footer-green",
    promoDescClass: isCJDW ? "promo-desc-purple" : "promo-desc",
    detailPage: isCJDW ? "detailProdukCJDW.html" : "detailProdukKeudai.html",
    accentColor: isCJDW ? "#6B5B82" : "#3E6652",
};

let halamanSekarang = 1;
const batasPerHalaman = 12;
let kataKunciSearch = "";

// ==========================================
// 1. AMBIL & RENDER PRODUK TERBAIK (/api/products/best)
// ==========================================
async function muatProdukTerbaik() {
    if (!wadahBanner) return;

    const params = new URLSearchParams({
        kategori: kategoriAktif,
        limit: 2,
    });

    try {
        const hasil = await fetchAPI(`/api/products/best?${params.toString()}`);
        const produkTerbaik = hasil.data || [];

        if (produkTerbaik.length === 0) {
            wadahBanner.innerHTML = `<p style="color: #fff; font-size: 13px;">Belum ada produk unggulan.</p>`;
            return;
        }

        wadahBanner.innerHTML = produkTerbaik
            .map((item) => {
                const fotoUrl = getGambarUrl(item.image_url);
                return `
                    <a href="${tema.detailPage}?id=${item.id}" class="${tema.miniCardClass}">
                        <img src="${fotoUrl}" alt="${item.nama_produk}">
                        <div class="${tema.miniFooterClass}">${item.nama_produk}<br>${formatRupiah(item.harga)}</div>
                    </a>
                `;
            })
            .join("");
    } catch (error) {
        console.error("Gagal memuat Produk Terbaik:", error.message);
        wadahBanner.innerHTML = `<p style="color: #fff; font-size: 12px;">Gagal memuat produk terbaik.</p>`;
    }
}

// ==========================================
// 2. AMBIL & RENDER PRODUK UTAMA (GRID BAWAH)
// ==========================================
async function muatKatalogProduk() {
    if (!wadahProduk) return;

    const params = new URLSearchParams({
        kategori: kategoriAktif,
        page: halamanSekarang,
        limit: batasPerHalaman,
    });

    if (kataKunciSearch.trim() !== "") {
        params.append("search", kataKunciSearch.trim());
    }

    try {
        const hasil = await fetchAPI(`/api/products?${params.toString()}`);
        const daftarProduk = hasil.data || [];
        const meta = hasil.meta_halaman;

        // Isi bagian "Produk Baru" dari produk paling mutakhir di halaman 1
        if (halamanSekarang === 1 && kataKunciSearch.trim() === "") {
            renderProdukBaru(daftarProduk);
        }

        if (daftarProduk.length === 0) {
            wadahProduk.innerHTML = `<p style="grid-column: 1 / -1; text-align: center; padding: 24px 0;">Produk "${kataKunciSearch}" tidak ditemukan di ${kategoriAktif}.</p>`;
            if (wadahPagination) wadahPagination.innerHTML = "";
            return;
        }

        wadahProduk.innerHTML = daftarProduk
            .map((item) => {
                const fotoUrl = getGambarUrl(item.image_url);
                const infoStok = item.stok <= 0 ? " (Habis)" : "";

                return `
                    <a href="${tema.detailPage}?id=${item.id}" class="${tema.cardClass}">
                        <div class="product-img-wrap">
                            <img src="${fotoUrl}" alt="${item.nama_produk}">
                        </div>
                        <div class="${tema.infoClass}">
                            <h4>${item.nama_produk}${infoStok}</h4>
                            <p>${formatRupiah(item.harga)}</p>
                        </div>
                    </a>
                `;
            })
            .join("");

        renderPagination(meta);
    } catch (error) {
        wadahProduk.innerHTML = `<p style="color: red; grid-column: 1 / -1;">Gagal memuat katalog: ${error.message}</p>`;
    }
}

// ==========================================
// 3. RENDER PRODUK BARU (PROMO HIGHLIGHT)
// ==========================================
function renderProdukBaru(daftarProduk) {
    if (!wadahPromo || daftarProduk.length === 0) return;

    const produkTerbaru = daftarProduk[0];
    const fotoUrl = getGambarUrl(produkTerbaru.image_url);
    const deskripsi =
        produkTerbaru.deskripsi ||
        (isCJDW
            ? "Produk pilihan berkualitas dengan bahan premium!"
            : "Produk alami kaya manfaat untuk kesehatanmu!");

    wadahPromo.innerHTML = `
        <a href="${tema.detailPage}?id=${produkTerbaru.id}" class="${tema.miniCardClass}">
            <img src="${fotoUrl}" alt="${produkTerbaru.nama_produk}">
            <div class="${tema.miniFooterClass}">${produkTerbaru.nama_produk}<br>${formatRupiah(produkTerbaru.harga)}</div>
        </a>
        <p class="${tema.promoDescClass}">${deskripsi}</p>
    `;
}

// ==========================================
// 4. NAVIGASI HALAMAN (PAGINATION)
// ==========================================
function renderPagination(meta) {
    if (!wadahPagination || !meta || meta.total_halaman <= 1) {
        if (wadahPagination) wadahPagination.innerHTML = "";
        return;
    }

    const { halaman_sekarang, total_halaman } = meta;
    const btnStyle = `padding: 8px 16px; border-radius: 20px; border: none; background: ${tema.accentColor}; color: #fff; cursor: pointer; font-family: inherit;`;

    wadahPagination.innerHTML = `
        <button type="button" style="${btnStyle} opacity: ${halaman_sekarang <= 1 ? 0.5 : 1};"
            onclick="gantiHalaman(${halaman_sekarang - 1})" ${halaman_sekarang <= 1 ? "disabled" : ""}>
            ← Sebelumnya
        </button>
        <span style="font-weight: 600; font-size: 14px;">
            Halaman ${halaman_sekarang} / ${total_halaman}
        </span>
        <button type="button" style="${btnStyle} opacity: ${halaman_sekarang >= total_halaman ? 0.5 : 1};"
            onclick="gantiHalaman(${halaman_sekarang + 1})" ${halaman_sekarang >= total_halaman ? "disabled" : ""}>
            Berikutnya →
        </button>
    `;
}

function gantiHalaman(halamanBaru) {
    halamanSekarang = halamanBaru;
    muatKatalogProduk();
    if (wadahProduk) {
        wadahProduk.scrollIntoView({ behavior: "smooth", block: "start" });
    }
}

// ==========================================
// 5. PREVIEW DROPDOWN SAAT KETIK + ENTER UNTUK FILTER
// ==========================================
if (inputSearch) {
    const searchBox = inputSearch.closest(".search-box");
    searchBox.style.position = "relative";

    const dropdownPreview = document.createElement("div");
    dropdownPreview.id = "search-preview-dropdown";
    Object.assign(dropdownPreview.style, {
        position: "absolute",
        top: "calc(100% + 8px)",
        right: "0",
        width: "310px",
        maxHeight: "340px",
        overflowY: "auto",
        backgroundColor: "#FFFFFF",
        borderRadius: "16px",
        boxShadow: "0 10px 25px rgba(0, 0, 0, 0.18)",
        border: "1px solid #E5E7EB",
        zIndex: "999",
        display: "none",
        color: "#2B2B2B",
    });
    searchBox.appendChild(dropdownPreview);

    function sembunyikanPreview() {
        dropdownPreview.style.display = "none";
    }

    async function eksekusiFilterUtama() {
        sembunyikanPreview();
        kataKunciSearch = inputSearch.value.trim();
        halamanSekarang = 1;
        await muatKatalogProduk();
        if (wadahProduk) {
            wadahProduk.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    }

    let jedaKetik;
    inputSearch.addEventListener("input", function () {
        clearTimeout(jedaKetik);
        const teks = inputSearch.value.trim();

        if (teks === "") {
            sembunyikanPreview();
            return;
        }

        jedaKetik = setTimeout(async () => {
            dropdownPreview.style.display = "block";
            dropdownPreview.innerHTML = `<div style="padding: 12px 16px; font-size: 13px; color: #666;">Mencari "${teks}"...</div>`;

            try {
                const params = new URLSearchParams({
                    kategori: kategoriAktif,
                    search: teks,
                    limit: 5,
                });
                const hasil = await fetchAPI(`/api/products?${params.toString()}`);
                const daftar = hasil.data || [];

                if (daftar.length === 0) {
                    dropdownPreview.innerHTML = `<div style="padding: 14px 16px; font-size: 13px; color: #666;">Produk tidak ditemukan.</div>`;
                    return;
                }

                const listHTML = daftar
                    .map((item) => {
                        const fotoUrl = getGambarUrl(item.image_url);
                        return `
                            <a href="${tema.detailPage}?id=${item.id}" 
                               style="display: flex; align-items: center; gap: 12px; padding: 10px 14px; text-decoration: none; color: inherit; border-bottom: 1px solid #F3F4F6;">
                                <img src="${fotoUrl}" alt="${item.nama_produk}" 
                                     style="width: 44px; height: 44px; border-radius: 10px; object-fit: cover; flex-shrink: 0; background: #F3F4F6;">
                                <div style="flex: 1; min-width: 0;">
                                    <div style="font-weight: 600; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                                        ${item.nama_produk}
                                    </div>
                                    <div style="font-size: 12px; color: ${tema.accentColor}; font-weight: 600;">
                                        ${formatRupiah(item.harga)}
                                    </div>
                                </div>
                            </a>
                        `;
                    })
                    .join("");

                dropdownPreview.innerHTML = `
                    ${listHTML}
                    <div id="btn-lihat-semua-search" 
                         style="padding: 10px 14px; text-align: center; font-size: 12px; font-weight: 600; color: ${tema.accentColor}; background: #F9FAFB; cursor: pointer;">
                        Tekan Enter untuk melihat semua hasil
                    </div>
                `;

                const btnLihatSemua = document.getElementById("btn-lihat-semua-search");
                if (btnLihatSemua) {
                    btnLihatSemua.addEventListener("click", eksekusiFilterUtama);
                }
            } catch (err) {
                dropdownPreview.innerHTML = `<div style="padding: 12px 16px; font-size: 13px; color: red;">Gagal memuat preview.</div>`;
            }
        }, 300);
    });

    inputSearch.addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
            event.preventDefault();
            eksekusiFilterUtama();
        } else if (event.key === "Escape") {
            sembunyikanPreview();
        }
    });

    document.addEventListener("click", function (event) {
        if (!searchBox.contains(event.target)) {
            sembunyikanPreview();
        }
    });
}

// ==========================================
// 6. TAMPILKAN JUMLAH ITEM KERANJANG DI ICON HEADER
// ==========================================
async function muatBadgeKeranjang() {
    const badgeEl = document.getElementById("cart-badge");
    if (!badgeEl || !ambilToken()) return;

    try {
        const hasil = await fetchAPI("/api/keranjang");
        const items = hasil.data || [];
        const totalQty = items.reduce((sum, item) => sum + (item.jumlah || 0), 0);

        if (totalQty > 0) {
            badgeEl.textContent = totalQty;
            badgeEl.style.display = "flex";
        }
    } catch (e) {
        // Abaikan jika token kadaluarsa
    }
}

muatBadgeKeranjang();
muatProdukTerbaik();
muatKatalogProduk();