// ==========================================
// HELPER BACA ISI TIKET JWT (DECODE PAYLOAD)
// ==========================================
function bacaPayloadJWT(token) {
    try {
        // Token JWT terdiri dari 3 bagian dipisah titik: Header.Payload.Signature
        const bagianPayload = token.split(".")[1];
        // Ubah teks Base64 menjadi string JSON, lalu ubah menjadi objek JavaScript
        const hasilDecode = atob(bagianPayload);
        return JSON.parse(hasilDecode);
    } catch (error) {
        return {};
    }
}

// ==========================================
// 1. LOGIKA HALAMAN SIGN IN (LOGIN)
// ==========================================
const formLogin = document.getElementById("form-login");

if (formLogin) {
    formLogin.addEventListener("submit", async function (event) {
        // Mencegah browser me-refresh halaman secara bawaan
        event.preventDefault();

        const email = document.getElementById("login-email").value;
        const password = document.getElementById("login-password").value;
        const btnSubmit = document.getElementById("btn-submit");

        // Ubah teks tombol agar user tahu proses sedang berjalan
        btnSubmit.textContent = "Memproses...";
        btnSubmit.disabled = true;

        try {
            const hasil = await fetchAPI("/api/login", {
                method: "POST",
                body: JSON.stringify({
                    email: email,
                    password: password,
                }),
            });

            // Simpan token JWT ke localStorage (sesuaikan nama key dengan return FastAPI-mu)
            const token = hasil.access_token || hasil.token;
            simpanToken(token);

            // Cek role di dalam tiket JWT untuk menentukan arah halaman
            const dataUser = bacaPayloadJWT(token);

            alert("Login berhasil!");
            if (dataUser.role === "admin") {
                window.location.href = "../admin/produk.html";
            } else {
                window.location.href = "../index.html";
            }
        } catch (error) {
            alert("Gagal Login: " + error.message);
            btnSubmit.textContent = "Selesai";
            btnSubmit.disabled = false;
        }
    });
}

// ==========================================
// 2. LOGIKA HALAMAN SIGN UP (REGISTER)
// ==========================================
const formRegister = document.getElementById("form-register");

if (formRegister) {
    formRegister.addEventListener("submit", async function (event) {
        event.preventDefault();

        const nama = document.getElementById("reg-nama").value;
        const email = document.getElementById("reg-email").value;
        const password = document.getElementById("reg-password").value;
        const btnSubmit = document.getElementById("btn-submit");

        btnSubmit.textContent = "Mendaftar...";
        btnSubmit.disabled = true;

        try {
            await fetchAPI("/api/register", {
                method: "POST",
                body: JSON.stringify({
                    nama: nama, // Ubah jadi 'username: nama' jika di Pydantic Backend pakai 'username'
                    email: email,
                    password: password,
                }),
            });

            alert("Akun berhasil dibuat! Silakan Sign In.");
            window.location.href = "login.html";
        } catch (error) {
            alert("Gagal Daftar: " + error.message);
            btnSubmit.textContent = "Selesai";
            btnSubmit.disabled = false;
        }
    });
}