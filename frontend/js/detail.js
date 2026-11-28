// ==========================================
// 1. AMBIL ID PRODUK DARI PARAMETER URL (?id=...)
// ==========================================
const paramsUrl = new URLSearchParams(window.location.search);
const idProduk = paramsUrl.get("id");

const isCJDW = window.location.pathname.includes("CJDW");
const halamanKatalog = isCJDW ? "CJDW.html" : "keudai.html";
const halamanCheckoutData = isCJDW ? "dataPembeliCJDW.html" : "dataPembeli_keudai.html";

let produkAktif = null;
let stokTersedia = 0;
let jumlahBeli = 1;

const btnKurang = document.getElementById("btn-kurang");
const btnTambah = document.getElementById("btn-tambah");
const inputQty = document.getElementById("qty-nilai");

// ==========================================
// 2. MUAT DETAIL PRODUK (GET /api/products/{id_produk})
// ==========================================
async function muatDetailProduk() {
    if (!idProduk) {
        alert("Produk tidak ditemukan.");
        window.location.href = halamanKatalog;
        return;
    }

    try {
        const hasil = await fetchAPI(`/api/products/${idProduk}`);
        const produk = hasil.data || hasil;
        produkAktif = produk;

        stokTersedia = parseInt(produk.stok, 10) || 0;

        document.title = `${produk.nama_produk} - Toko Cikgu`;
        document.getElementById("header-nama-produk").textContent = produk.nama_produk;
        document.getElementById("detail-foto").src = getGambarUrl(produk.image_url);
        document.getElementById("detail-foto").alt = produk.nama_produk;
        document.getElementById("detail-nama").textContent = produk.nama_produk;
        document.getElementById("detail-harga").textContent = formatRupiah(produk.harga);
        document.getElementById("detail-stok").textContent = `STOK: ${stokTersedia}`;
        document.getElementById("detail-deskripsi").textContent =
            produk.deskripsi || "Produk berkualitas pilihan dari Toko Cikgu.";

        const btnBeli = document.getElementById("btn-beli-sekarang");
        const btnKeranjang = document.getElementById("btn-tambah-keranjang");

        if (stokTersedia <= 0) {
            if (btnBeli) {
                btnBeli.textContent = "Stok Habis";
                btnBeli.disabled = true;
                btnBeli.style.opacity = "0.5";
            }
            if (btnKeranjang) {
                btnKeranjang.disabled = true;
                btnKeranjang.style.opacity = "0.5";
            }
            if (inputQty) {
                inputQty.value = 0;
                inputQty.disabled = true;
            }
        } else if (inputQty) {
            inputQty.max = stokTersedia;
            inputQty.value = 1;
        }
    } catch (error) {
        alert("Gagal memuat detail produk: " + error.message);
        window.location.href = halamanKatalog;
    }
}

// ==========================================
// 3. KONTROL JUMLAH (KETIK LANGSUNG + TOMBOL - / +)
// ==========================================
function sinkronkanJumlah(nilaiBaru, tampilkanAlert = true) {
    if (stokTersedia <= 0) {
        jumlahBeli = 0;
        if (inputQty) inputQty.value = 0;
        return;
    }

    let angka = parseInt(nilaiBaru, 10);

    if (isNaN(angka) || angka < 1) {
        angka = 1;
    } else if (angka > stokTersedia) {
        if (tampilkanAlert) {
            alert(`Maksimal pembelian sesuai sisa stok (${stokTersedia}).`);
        }
        angka = stokTersedia;
    }

    jumlahBeli = angka;
    if (inputQty) inputQty.value = jumlahBeli;
}

if (btnKurang && btnTambah && inputQty) {
    btnKurang.addEventListener("click", () => {
        sinkronkanJumlah(jumlahBeli - 1, false);
    });

    btnTambah.addEventListener("click", () => {
        sinkronkanJumlah(jumlahBeli + 1, true);
    });

    // Validasi saat user sedang mengetik angka melebihi stok
    inputQty.addEventListener("input", () => {
        const nilaiKetik = parseInt(inputQty.value, 10);
        if (!isNaN(nilaiKetik)) {
            if (nilaiKetik > stokTersedia) {
                sinkronkanJumlah(stokTersedia, true);
            } else if (nilaiKetik >= 1) {
                jumlahBeli = nilaiKetik;
            }
        }
    });

    // Rapikan otomatis jika input dikosongkan atau diisi 0 saat selesai mengetik
    inputQty.addEventListener("change", () => {
        sinkronkanJumlah(inputQty.value, true);
    });
}

// ==========================================
// 4. BUTTON 1: + KERANJANG (SIMPAN & KEMBALI KE KATALOG)
// ==========================================
const btnTambahKeranjang = document.getElementById("btn-tambah-keranjang");

if (btnTambahKeranjang) {
    btnTambahKeranjang.addEventListener("click", async () => {
        if (!ambilToken()) {
            alert("Silakan Sign In terlebih dahulu untuk menambahkan ke keranjang.");
            redirectKeLogin();
            return;
        }

        if (stokTersedia <= 0) return;
        if (inputQty) sinkronkanJumlah(inputQty.value, false);

        btnTambahKeranjang.textContent = "Menyimpan...";
        btnTambahKeranjang.disabled = true;

        try {
            await fetchAPI("/api/keranjang", {
                method: "POST",
                body: JSON.stringify({
                    id_produk: parseInt(idProduk, 10),
                    jumlah: jumlahBeli,
                }),
            });

            alert(`"${produkAktif.nama_produk}" (${jumlahBeli}x) berhasil masuk ke keranjang!`);
            window.location.href = halamanKatalog;
        } catch (error) {
            alert("Gagal menambahkan ke keranjang: " + error.message);
            btnTambahKeranjang.textContent = "+ Keranjang";
            btnTambahKeranjang.disabled = false;
        }
    });
}

// ==========================================
// 5. BUTTON 2: BELI SEKARANG (CHECKOUT PRODUK TERPILIH SAJA)
// ==========================================
const btnBeliSekarang = document.getElementById("btn-beli-sekarang");

if (btnBeliSekarang) {
    btnBeliSekarang.addEventListener("click", () => {
        if (!ambilToken()) {
            alert("Silakan Sign In terlebih dahulu sebelum melakukan pembelian.");
            redirectKeLogin();
            return;
        }

        if (stokTersedia <= 0 || !produkAktif) return;
        if (inputQty) sinkronkanJumlah(inputQty.value, false);

        const itemTerpilih = [
            {
                id_produk: produkAktif.id,
                nama_produk: produkAktif.nama_produk,
                kategori: produkAktif.kategori,
                harga: produkAktif.harga,
                image_url: produkAktif.image_url,
                jumlah: jumlahBeli,
            },
        ];

        localStorage.setItem("checkout_terpilih", JSON.stringify(itemTerpilih));
        window.location.href = halamanCheckoutData;
    });
}

muatDetailProduk();