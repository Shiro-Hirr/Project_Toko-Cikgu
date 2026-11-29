// ==========================================
// KONFIGURASI UPLOAD & KONVERSI GAMBAR (CLOUDINARY)
// ==========================================
const CLOUDINARY_CLOUD_NAME = "bp4yfsli";
const CLOUDINARY_UPLOAD_PRESET = "Toko-Cikgu";

async function uploadKeCloudinary(sumber) {
    if (
        !CLOUDINARY_CLOUD_NAME ||
        CLOUDINARY_CLOUD_NAME === "TEMPEL_CLOUD_NAME_KAMU" ||
        !CLOUDINARY_UPLOAD_PRESET ||
        CLOUDINARY_UPLOAD_PRESET === "TEMPEL_UPLOAD_PRESET_KAMU"
    ) {
        throw new Error("Cloud Name atau Upload Preset Cloudinary belum diisi di Frontend/js/admin.js");
    }

    const endpoint = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;

    // Jika sumber berupa link teks (URL)
    if (typeof sumber === "string") {
        const urlTrim = sumber.trim();

        // 1. Jika nama file lokal di Frontend/images/ (misal "madu.jpg"), biarkan apa adanya
        if (!urlTrim.startsWith("http://") && !urlTrim.startsWith("https://")) {
            return urlTrim;
        }

        // 2. Jika sudah berupa link Cloudinary, langsung gunakan
        if (urlTrim.includes("res.cloudinary.com")) {
            return urlTrim;
        }

        // 3. Kirim link eksternal apa pun ke Cloudinary untuk dikonversi jadi link permanen
        const formDataUrl = new FormData();
        formDataUrl.append("file", urlTrim);
        formDataUrl.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

        const resUrl = await fetch(endpoint, {
            method: "POST",
            body: formDataUrl,
        });

        const dataUrl = await resUrl.json();
        if (resUrl.ok && dataUrl.secure_url) {
            return dataUrl.secure_url;
        }

        // 4. Fallback: unduh gambar lewat browser sebagai Blob lalu unggah ke Cloudinary
        try {
            const imgRes = await fetch(urlTrim);
            if (!imgRes.ok) throw new Error("Link gambar tidak dapat diakses");

            const blob = await imgRes.blob();
            if (!blob.type.startsWith("image/")) {
                throw new Error("Link tersebut bukan file gambar langsung (klik kanan gambar -> Copy image address).");
            }

            const formDataBlob = new FormData();
            formDataBlob.append("file", blob, "converted-image.png");
            formDataBlob.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

            const resBlob = await fetch(endpoint, {
                method: "POST",
                body: formDataBlob,
            });

            const dataBlob = await resBlob.json();
            if (resBlob.ok && dataBlob.secure_url) {
                return dataBlob.secure_url;
            }
        } catch (fallbackErr) {
            throw new Error(
                dataUrl.error?.message ||
                fallbackErr.message ||
                "Link gagal dikonversi ke Cloudinary. Coba simpan gambar lalu pilih dari perangkat."
            );
        }
    }

    // Jika sumber berupa File dari penyimpanan lokal
    const formData = new FormData();
    formData.append("file", sumber);
    formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

    const response = await fetch(endpoint, {
        method: "POST",
        body: formData,
    });

    const hasil = await response.json();
    if (!response.ok || !hasil.secure_url) {
        throw new Error(hasil.error?.message || "Gagal mengunggah gambar ke Cloudinary");
    }

    return hasil.secure_url;
}

// ==========================================
// 0. PROTEKSI HALAMAN ADMIN (FRONTEND GUARD)
// ==========================================
(function cekAksesAdmin() {
    const token = ambilToken();
    if (!token) {
        alert("Silakan login sebagai Admin terlebih dahulu.");
        redirectKeLogin();
        return;
    }

    try {
        const payload = JSON.parse(atob(token.split(".")[1]));
        if (payload.role !== "admin") {
            alert("Akses ditolak! Halaman ini khusus Admin.");
            window.location.href = "../index.html";
        }
    } catch (e) {
        redirectKeLogin();
    }
})();

let cacheProdukAdmin = [];

function renderKartuAdmin(item, bisaEdit = true) {
    const isCJDW = item.kategori === "CJDW";
    const cardClass = isCJDW ? "product-card-purple" : "product-card-green";
    const infoClass = isCJDW ? "product-info-purple" : "product-info-green";
    const fotoUrl = getGambarUrl(item.image_url);
    const aksiKlik = bisaEdit ? `onclick="bukaModalEdit(${item.id})" style="cursor: pointer;"` : "";

    return `
        <div class="${cardClass}" ${aksiKlik} title="Klik untuk edit atau hapus produk">
            <div class="product-img-wrap">
                <img src="${fotoUrl}" alt="${item.nama_produk}" onerror="this.src='https://placehold.co/400x400?text=Toko+Cikgu'">
            </div>
            <div class="${infoClass}">
                <h4>${item.nama_produk}</h4>
                <p>${formatRupiah(item.harga)}</p>
                <small style="font-size: 11px; opacity: 0.85;">Stok: ${item.stok} • ${item.kategori}</small>
            </div>
        </div>
    `;
}

// ==========================================
// 1. HALAMAN UTAMA PRODUK ADMIN (admin/produk.html)
// ==========================================
const gridProdukAdmin = document.getElementById("admin-product-grid");

async function muatSemuaProdukAdmin() {
    if (!gridProdukAdmin) return;

    try {
        const hasil = await fetchAPI("/api/products?limit=100");
        cacheProdukAdmin = hasil.data || [];

        if (cacheProdukAdmin.length === 0) {
            gridProdukAdmin.innerHTML = "<p>Belum ada produk. Klik '+ Tambah Produk' untuk mulai mengisi katalog.</p>";
            return;
        }

        gridProdukAdmin.innerHTML = cacheProdukAdmin.map((item) => renderKartuAdmin(item, true)).join("");
    } catch (error) {
        gridProdukAdmin.innerHTML = `<p style="color: red;">Gagal memuat produk: ${error.message}</p>`;
    }
}

muatSemuaProdukAdmin();

// ==========================================
// 2. HALAMAN KATEGORI ADMIN (admin/kategori.html)
// ==========================================
const gridHerbalAdmin = document.getElementById("admin-kategori-herbal");
const gridButikAdmin = document.getElementById("admin-kategori-butik");

async function muatKategoriAdmin() {
    if (!gridHerbalAdmin || !gridButikAdmin) return;

    try {
        const hasil = await fetchAPI("/api/products?limit=100");
        cacheProdukAdmin = hasil.data || [];

        const produkHerbal = cacheProdukAdmin.filter((p) => p.kategori !== "CJDW");
        const produkButik = cacheProdukAdmin.filter((p) => p.kategori === "CJDW");

        gridHerbalAdmin.innerHTML =
            produkHerbal.length > 0
                ? produkHerbal.map((item) => renderKartuAdmin(item, true)).join("")
                : "<p>Belum ada produk Herbal (Keudai).</p>";

        gridButikAdmin.innerHTML =
            produkButik.length > 0
                ? produkButik.map((item) => renderKartuAdmin(item, true)).join("")
                : "<p>Belum ada produk Butik (CJDW).</p>";
    } catch (error) {
        gridHerbalAdmin.innerHTML = `<p style="color: red;">Gagal memuat data: ${error.message}</p>`;
    }
}

muatKategoriAdmin();

// ==========================================
// 3. HALAMAN RINGKASAN STOK (admin/keteranganProduk.html)
// ==========================================
const listStokHerbal = document.getElementById("stok-herbal-list");
const listStokButik = document.getElementById("stok-butik-list");

async function muatRingkasanStok() {
    if (!listStokHerbal || !listStokButik) return;

    try {
        const hasil = await fetchAPI("/api/products?limit=100");
        const daftarProduk = hasil.data || [];

        const produkHerbal = daftarProduk.filter((p) => p.kategori !== "CJDW");
        const produkButik = daftarProduk.filter((p) => p.kategori === "CJDW");

        listStokHerbal.innerHTML =
            produkHerbal.length > 0
                ? produkHerbal
                      .map((p) => `<div class="stock-row"><span>${p.nama_produk}</span><span>: ${p.stok}×</span></div>`)
                      .join("")
                : "<p style='font-size: 13px;'>Belum ada produk herbal.</p>";

        listStokButik.innerHTML =
            produkButik.length > 0
                ? produkButik
                      .map((p) => `<div class="stock-row"><span>${p.nama_produk}</span><span>: ${p.stok}×</span></div>`)
                      .join("")
                : "<p style='font-size: 13px;'>Belum ada produk butik.</p>";
    } catch (error) {
        listStokHerbal.innerHTML = `<p style="color: red;">Gagal memuat stok: ${error.message}</p>`;
    }
}

muatRingkasanStok();

// ==========================================
// 4. HALAMAN TAMBAH STOK CEPAT (admin/tambahStok.html)
// ==========================================
const gridStokAdmin = document.getElementById("admin-stok-grid");

async function muatHalamanTambahStok() {
    if (!gridStokAdmin) return;

    try {
        const hasil = await fetchAPI("/api/products?limit=100");
        const daftarProduk = hasil.data || [];

        if (daftarProduk.length === 0) {
            gridStokAdmin.innerHTML = "<p>Belum ada produk di database.</p>";
            return;
        }

        gridStokAdmin.innerHTML = daftarProduk
            .map((item) => {
                const isCJDW = item.kategori === "CJDW";
                const cardClass = isCJDW ? "product-card-purple" : "product-card-green";
                const infoClass = isCJDW ? "product-info-purple" : "product-info-green";
                const fotoUrl = getGambarUrl(item.image_url);

                return `
                    <div>
                        <div class="${cardClass}">
                            <div class="product-img-wrap"><img src="${fotoUrl}" alt="${item.nama_produk}" onerror="this.src='https://placehold.co/400x400?text=Toko+Cikgu'"></div>
                            <div class="${infoClass}">
                                <h4>${item.nama_produk}</h4>
                                <p>${formatRupiah(item.harga)}</p>
                            </div>
                        </div>
                        <div class="stock-badge" style="cursor: pointer;" 
                             onclick="tambahStokProduk(${item.id}, '${item.nama_produk.replace(/'/g, "\\'")}', ${item.stok})">
                            <span>STOK: ${item.stok}</span>
                            <span>+ Tambah Stok [${item.stok} +]</span>
                        </div>
                    </div>
                `;
            })
            .join("");
    } catch (error) {
        gridStokAdmin.innerHTML = `<p style="color: red;">Gagal memuat daftar stok: ${error.message}</p>`;
    }
}

async function tambahStokProduk(idProduk, namaProduk, stokSekarang) {
    const inputTambahan = prompt(
        `Stok "${namaProduk}" saat ini: ${stokSekarang}.\nMasukkan jumlah stok tambahan:`,
        "10"
    );

    if (inputTambahan === null) return;
    const tambahan = parseInt(inputTambahan, 10);

    if (isNaN(tambahan) || tambahan <= 0) {
        alert("Masukkan angka penambahan stok yang valid (lebih dari 0).");
        return;
    }

    const stokBaru = stokSekarang + tambahan;

    try {
        await fetchAPI(`/api/products/${idProduk}`, {
            method: "PUT",
            body: JSON.stringify({ stok: stokBaru }),
        });

        alert(`Stok "${namaProduk}" berhasil diperbarui menjadi ${stokBaru}!`);
        await muatHalamanTambahStok();
    } catch (error) {
        alert("Gagal memperbarui stok: " + error.message);
    }
}

muatHalamanTambahStok();

// ==========================================
// 5. HALAMAN DATA PEMBELI (admin/dataPembeli.html)
// ==========================================
const tabelDataPembeli = document.getElementById("tabel-data-pembeli");

async function muatDataPembeliAdmin() {
    if (!tabelDataPembeli) return;

    try {
        const hasil = await fetchAPI("/api/admin/pesanan");
        const daftarPesanan = hasil.data || [];

        if (daftarPesanan.length === 0) {
            tabelDataPembeli.innerHTML = `<tr><td colspan="6" style="text-align: center;">Belum ada transaksi masuk.</td></tr>`;
            return;
        }

        tabelDataPembeli.innerHTML = daftarPesanan
            .map((trx) => {
                let namaPenerima = trx.nama_akun || "-";
                let telpPenerima = "-";
                let alamatBersih = trx.alamat_kirim || "-";

                const matchFormat = alamatBersih.match(/^(.+?)\s*\(([^)]+)\)\s*-\s*(.+)$/);
                if (matchFormat) {
                    namaPenerima = matchFormat[1].trim();
                    telpPenerima = matchFormat[2].trim();
                    alamatBersih = matchFormat[3].trim();
                }

                const warnaStatus = trx.status_pembayaran === "Lunas" ? "#2E7D32" : "#B45309";
                const daftarItem = (trx.detail_barang || [])
                    .map((b) => `${b.kuantitas}x ${b.nama_produk}`)
                    .join(", ");

                return `
                    <tr>
                        <td>${trx.email_akun || "-"}</td>
                        <td><strong>${namaPenerima}</strong></td>
                        <td>${telpPenerima}</td>
                        <td>
                            ${alamatBersih}
                            ${daftarItem ? `<br><small style="color: #555;">Item: ${daftarItem}</small>` : ""}
                        </td>
                        <td><strong>${formatRupiah(trx.total_akhir)}</strong></td>
                        <td>
                            <strong>${trx.no_pesanan}</strong><br>
                            <span style="font-size: 12px; font-weight: 700; color: ${warnaStatus};">
                                (${trx.status_pembayaran})
                            </span>
                        </td>
                    </tr>
                `;
            })
            .join("");
    } catch (error) {
        tabelDataPembeli.innerHTML = `<tr><td colspan="6" style="color: red;">Gagal memuat data pembeli: ${error.message}</td></tr>`;
    }
}

muatDataPembeliAdmin();

// ==========================================
// 6. TAMBAH PRODUK BARU (admin/tambahProduk.html)
// ==========================================
const boxUpload = document.getElementById("box-upload-foto");
const inputFoto = document.getElementById("input-foto");
const inputUrlGambar = document.getElementById("input-url-gambar");
const previewFoto = document.getElementById("preview-foto");
const placeholderUpload = document.getElementById("placeholder-upload");
const formTambahProduk = document.getElementById("form-tambah-produk");

function tampilkanPreviewTambah(sumber) {
    if (!previewFoto || !placeholderUpload) return;

    if (!sumber) {
        previewFoto.style.display = "none";
        placeholderUpload.style.display = "block";
        return;
    }

    previewFoto.src = sumber;
    previewFoto.style.display = "block";
    placeholderUpload.style.display = "none";

    previewFoto.onerror = () => {
        previewFoto.style.display = "none";
        placeholderUpload.style.display = "block";
    };
}

if (boxUpload && inputFoto) {
    boxUpload.addEventListener("click", () => inputFoto.click());

    inputFoto.addEventListener("change", function () {
        const file = this.files[0];
        if (file) {
            if (inputUrlGambar) inputUrlGambar.value = "";
            tampilkanPreviewTambah(URL.createObjectURL(file));
        }
    });
}

if (inputUrlGambar) {
    inputUrlGambar.addEventListener("input", function () {
        const url = this.value.trim();
        if (url && inputFoto) inputFoto.value = "";
        tampilkanPreviewTambah(url ? getGambarUrl(url) : "");
    });
}

if (formTambahProduk) {
    formTambahProduk.addEventListener("submit", async function (event) {
        event.preventDefault();

        const btnSimpan = document.getElementById("btn-simpan-produk");
        btnSimpan.disabled = true;

        try {
            let finalImageUrl = inputUrlGambar ? inputUrlGambar.value.trim() : "";
            const fileGambar = inputFoto && inputFoto.files.length > 0 ? inputFoto.files[0] : null;

            if (fileGambar) {
                btnSimpan.textContent = "Mengunggah foto...";
                finalImageUrl = await uploadKeCloudinary(fileGambar);
            } else if (finalImageUrl) {
                if (
                    (finalImageUrl.startsWith("http://") || finalImageUrl.startsWith("https://")) &&
                    !finalImageUrl.includes("res.cloudinary.com")
                ) {
                    btnSimpan.textContent = "Mengonversi link...";
                }
                finalImageUrl = await uploadKeCloudinary(finalImageUrl);
            }

            btnSimpan.textContent = "Menyimpan produk...";
            const dataProduk = {
                nama: document.getElementById("input-nama").value.trim(),
                harga: parseInt(document.getElementById("input-harga").value, 10),
                stok: parseInt(document.getElementById("input-stok").value, 10),
                kategori: document.getElementById("input-kategori").value,
                deskripsi: document.getElementById("input-deskripsi").value.trim(),
                image_url: finalImageUrl || null,
            };

            await fetchAPI("/api/products", {
                method: "POST",
                body: JSON.stringify(dataProduk),
            });

            alert("Produk berhasil ditambahkan!");
            window.location.href = "produk.html";
        } catch (error) {
            alert("Gagal menambah produk: " + error.message);
            btnSimpan.textContent = "Tambah Produk";
            btnSimpan.disabled = false;
        }
    });
}

// ==========================================
// 7. MODAL EDIT & HAPUS PRODUK (KLIK KARTU)
// ==========================================
function bukaModalEdit(idProduk) {
    const produk = cacheProdukAdmin.find((p) => p.id === idProduk);
    if (!produk) return;

    const modalLama = document.getElementById("modal-edit-produk");
    if (modalLama) modalLama.remove();

    const modal = document.createElement("div");
    modal.id = "modal-edit-produk";
    Object.assign(modal.style, {
        position: "fixed",
        inset: "0",
        backgroundColor: "rgba(0,0,0,0.55)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: "1000",
        padding: "16px",
    });

    modal.innerHTML = `
        <div style="background: #FAF9EE; border-radius: 20px; padding: 24px; width: 100%; max-width: 460px; max-height: 90vh; overflow-y: auto; box-shadow: 0 12px 30px rgba(0,0,0,0.25);">
            <h3 style="font-family: 'Fredoka', sans-serif; font-size: 22px; margin-bottom: 16px;">Edit Produk</h3>
            <div style="margin-bottom: 12px;">
                <label style="font-weight: 600; font-size: 13px;">Nama Produk:</label>
                <input type="text" id="edit-nama" class="input-admin" value="${produk.nama_produk}">
            </div>
            <div style="margin-bottom: 12px;">
                <label style="font-weight: 600; font-size: 13px;">Kategori:</label>
                <select id="edit-kategori" class="input-admin">
                    <option value="Keudai" ${produk.kategori !== "CJDW" ? "selected" : ""}>Keudai Cikgu (Herbal)</option>
                    <option value="CJDW" ${produk.kategori === "CJDW" ? "selected" : ""}>Butik CJDW</option>
                </select>
            </div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 12px;">
                <div>
                    <label style="font-weight: 600; font-size: 13px;">Harga (Rp):</label>
                    <input type="number" id="edit-harga" class="input-admin" value="${produk.harga}">
                </div>
                <div>
                    <label style="font-weight: 600; font-size: 13px;">Stok:</label>
                    <input type="number" id="edit-stok" class="input-admin" value="${produk.stok}">
                </div>
            </div>
            <div style="margin-bottom: 12px;">
                <label style="font-weight: 600; font-size: 13px;">Ganti Foto dari Perangkat:</label>
                <input type="file" id="edit-file-gambar" accept="image/*" class="input-admin" style="padding: 8px 12px; font-size: 13px;">
            </div>
            <div style="margin-bottom: 12px;">
                <label style="font-weight: 600; font-size: 13px;">Atau Link URL / Nama File Gambar (Otomatis ke Cloudinary):</label>
                <input type="text" id="edit-image-url" class="input-admin" value="${produk.image_url || ""}" placeholder="Tempel link gambar dari web mana pun...">
            </div>
            <div style="margin-bottom: 18px;">
                <label style="font-weight: 600; font-size: 13px;">Deskripsi:</label>
                <textarea id="edit-deskripsi" class="input-admin" rows="3">${produk.deskripsi || ""}</textarea>
            </div>
            <div style="display: flex; justify-content: space-between; gap: 10px;">
                <button type="button" onclick="hapusProdukAdmin(${produk.id})" 
                        style="background: #DC2626; color: #fff; border: none; border-radius: 20px; padding: 10px 18px; font-weight: 600; cursor: pointer;">
                    Hapus
                </button>
                <div style="display: flex; gap: 8px;">
                    <button type="button" onclick="document.getElementById('modal-edit-produk').remove()" 
                            style="background: #9CA3AF; color: #fff; border: none; border-radius: 20px; padding: 10px 18px; font-weight: 600; cursor: pointer;">
                        Batal
                    </button>
                    <button type="button" id="btn-simpan-edit" onclick="simpanEditProduk(${produk.id})" class="btn-pill-green" 
                            style="border: none; cursor: pointer; padding: 10px 20px;">
                        Simpan
                    </button>
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
}

async function simpanEditProduk(idProduk) {
    const btnSimpanEdit = document.getElementById("btn-simpan-edit");
    btnSimpanEdit.disabled = true;

    try {
        let finalImageUrl = document.getElementById("edit-image-url").value.trim();
        const inputFileEdit = document.getElementById("edit-file-gambar");
        const fileBaru = inputFileEdit && inputFileEdit.files.length > 0 ? inputFileEdit.files[0] : null;

        if (fileBaru) {
            btnSimpanEdit.textContent = "Mengunggah foto...";
            finalImageUrl = await uploadKeCloudinary(fileBaru);
        } else if (finalImageUrl) {
            if (
                (finalImageUrl.startsWith("http://") || finalImageUrl.startsWith("https://")) &&
                !finalImageUrl.includes("res.cloudinary.com")
            ) {
                btnSimpanEdit.textContent = "Mengonversi link...";
            }
            finalImageUrl = await uploadKeCloudinary(finalImageUrl);
        }

        btnSimpanEdit.textContent = "Menyimpan...";
        const payload = {
            nama: document.getElementById("edit-nama").value.trim(),
            kategori: document.getElementById("edit-kategori").value,
            harga: parseInt(document.getElementById("edit-harga").value, 10),
            stok: parseInt(document.getElementById("edit-stok").value, 10),
            image_url: finalImageUrl || null,
            deskripsi: document.getElementById("edit-deskripsi").value.trim(),
        };

        await fetchAPI(`/api/products/${idProduk}`, {
            method: "PUT",
            body: JSON.stringify(payload),
        });

        document.getElementById("modal-edit-produk").remove();
        alert("Produk berhasil diperbarui!");
        await muatSemuaProdukAdmin();
        await muatKategoriAdmin();
    } catch (error) {
        alert("Gagal menyimpan perubahan: " + error.message);
        btnSimpanEdit.disabled = false;
        btnSimpanEdit.textContent = "Simpan";
    }
}

async function hapusProdukAdmin(idProduk) {
    if (!confirm("Yakin ingin menghapus produk ini secara permanen?")) return;

    try {
        await fetchAPI(`/api/products/${idProduk}`, {
            method: "DELETE",
        });

        document.getElementById("modal-edit-produk").remove();
        alert("Produk berhasil dihapus.");
        await muatSemuaProdukAdmin();
        await muatKategoriAdmin();
    } catch (error) {
        alert("Gagal menghapus produk: " + error.message);
    }
}