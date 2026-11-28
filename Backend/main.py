#IMPORT PROT AN
from fastapi import FastAPI, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
import mysql.connector
from pydantic import BaseModel, Field
import bcrypt
import jwt
from datetime import datetime, timedelta
from typing import Optional
import os
import shutil
from fastapi import File, UploadFile
from fastapi.staticfiles import StaticFiles
import math
from fastapi.responses import FileResponse
#IMPORT PROT AN

#DECLARE PARAM & FUNCTION
SECRET_KEY = "rahasia_dagang_toko_cikgu_hehe"
security_bearer = HTTPBearer()
ALGORITHM = "HS256"
WAKTU_KADALUARSA = 120

def verif_tiket(kredensial : HTTPAuthorizationCredentials = Depends(security_bearer)):
    try :
        token = kredensial.credentials
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        email_cek = payload.get("sub")
        if email_cek is None:
            raise HTTPException(status_code=401, detail="Tiket Tidak Valid")
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Tiket Sudah Kadaluarsa")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Tiket Palsu atau Rusak")

def verif_admin(payload: dict = Depends(verif_tiket)):
    jabatan = payload.get("role")

    if jabatan != "admin":
        raise HTTPException(status_code=403, detail="Akses ditolak! Anda bukan Admin.")
    
    return payload
    
def buat_jwt(data_user : dict):
    data_encode = data_user.copy()
    waktu_exp = datetime.utcnow() + timedelta(minutes=WAKTU_KADALUARSA)
    data_encode.update({"exp" : waktu_exp})
    tiket = jwt.encode(data_encode, SECRET_KEY, algorithm=ALGORITHM)
    return tiket

def buat_nopesanan(kursor):
    waktu = datetime.now()
    urutan = 0
    tgl_sekarang = waktu.strftime("%Y%m%d")
    pola = f"TRX-{tgl_sekarang}-%"
    sql_cek = "select no_pesanan from transaksi where no_pesanan like %s order by id desc limit 1"
    kursor.execute(sql_cek,(pola,))
    tgl_akhir = kursor.fetchone()
    if not tgl_akhir:
        urutan = 1
    else :
        nota_lama = tgl_akhir["no_pesanan"]
        urutan_lama = int(nota_lama.split('-')[2]) 
        urutan = urutan_lama + 1
    return f"TRX-{tgl_sekarang}-{urutan:03d}"
    

def acak_pw(pw_asli : str):
    pw_bytes = pw_asli.encode('utf-8')
    hashed_pw = bcrypt.hashpw(pw_bytes, bcrypt.gensalt())
    return hashed_pw.decode('utf-8')

def cek_pw(pw_asli : str, pw_hash : str):
    return bcrypt.checkpw(pw_asli.encode('utf-8'), pw_hash.encode('utf-8'))

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


BASE_DIR = os.path.dirname(os.path.abspath(__file__))

if os.getenv("VERCEL"):
    folder_tujuan = "/tmp/static/images"
else:
    folder_tujuan = os.path.join(BASE_DIR, "static", "images")

os.makedirs(folder_tujuan, exist_ok=True)

@app.get("/static/images/{nama_file}")
def ambil_gambar_produk(nama_file: str):
    dir_repo = os.path.join(BASE_DIR, "static", "images")
    dir_tmp = os.path.join("/tmp", "static", "images")

    path_repo = os.path.join(dir_repo, nama_file)
    path_tmp = os.path.join(dir_tmp, nama_file)

    if os.path.exists(path_repo):
        return FileResponse(path_repo)
    if os.path.exists(path_tmp):
        return FileResponse(path_tmp)

    isi_repo = os.listdir(dir_repo) if os.path.exists(dir_repo) else "folder_tidak_ada"
    raise HTTPException(
        status_code=404,
        detail={
            "pesan": "Gambar tidak ditemukan",
            "dicari": nama_file,
            "isi_folder_server": isi_repo
        }
    )

def buka_koneksi():
    koneksi = mysql.connector.connect(
        host=os.getenv("DB_HOST", "localhost"),
        port=int(os.getenv("DB_PORT") or 3306),
        user=os.getenv("DB_USER", "root"),
        password=os.getenv("DB_PASSWORD", ""),
        database=os.getenv("DB_NAME", "projek_pkk"),
        connection_timeout=10
    )
    return koneksi
#DECLARE PARAM & FUNCTION


#PYDANTIC CLASS
# Tambahkan di bagian #PYDANTIC CLASS
class UpdateProfilUser(BaseModel):
    nama: Optional[str] = None
    no_telp: Optional[str] = None
    alamat: Optional[str] = None
    edit_profil: bool = False

class ProdukBaru(BaseModel):
    nama: Optional[str] = None
    harga: Optional[int] = None
    stok: Optional[int] = None
    kategori: Optional[str] = None
    deskripsi: Optional[str] = None
    image_url: Optional[str] = None

class UserRegister(BaseModel):
    nama : str
    email : str
    password : str = Field(max_length=70)

class UserLogin(BaseModel):
    email : str
    password : str

class ItemKeranjang(BaseModel):
    id_produk : int
    jumlah : int

class Checkout(BaseModel):
    ongkir : int
    diskon : int
    metode : str
    alamat : str
    items: Optional[list[ItemKeranjang]] = None
#PYDANTIC CLASS


#ENDPOINT
@app.get("/api/products")
def getAllProduk(
    search: Optional[str] = None,
    kategori: Optional[str] = None,
    page: int = 1,
    limit: int = 10
):
    if page < 1:
        page = 1
    if limit < 1:
        limit = 10

    offset = (page - 1) * limit

    db = buka_koneksi()
    kursor = db.cursor(dictionary=True)

    # Susun filter dinamis agar search dan kategori bisa dipakai bersamaan maupun terpisah
    kondisi = []
    parameter = []

    if search:
        kondisi.append("nama_produk LIKE %s")
        parameter.append(f"%{search}%")

    if kategori:
        kondisi.append("kategori = %s")
        parameter.append(kategori)

    where_clause = "WHERE " + " AND ".join(kondisi) if kondisi else ""

    # 1. Hitung total data sesuai filter
    sql_count = f"SELECT COUNT(*) as total FROM produk {where_clause}"
    kursor.execute(sql_count, tuple(parameter))
    total_data = kursor.fetchone()["total"]
    total_halaman = math.ceil(total_data / limit) if total_data > 0 else 1

    # 2. Ambil data produk sesuai filter + pagination
    sql_data = f"SELECT * FROM produk {where_clause} ORDER BY id DESC LIMIT %s OFFSET %s"
    kursor.execute(sql_data, tuple(parameter + [limit, offset]))

    hasil = kursor.fetchall()
    kursor.close()
    db.close()

    return {
        "status": "berhasil",
        "meta_halaman": {
            "halaman_sekarang": page,
            "batas_per_halaman": limit,
            "total_produk": total_data,
            "total_halaman": total_halaman
        },
        "data": hasil
    }

@app.post("/api/products")
def addProduk(data: ProdukBaru, admin: dict = Depends(verif_admin)):
    db = buka_koneksi()
    kursor = db.cursor()
    sql = "INSERT INTO produk (nama_produk, harga, stok, deskripsi, kategori, image_url) VALUES (%s,%s,%s,%s,%s,%s)"
    values = (data.nama, data.harga, data.stok, data.deskripsi, data.kategori, data.image_url)
    kursor.execute(sql, values)
    db.commit()
    idbaru = kursor.lastrowid

    kursor.close()
    db.close()

    return {
        "status": "berhasil",
        "pesan": f"produk {data.nama} berhasil ditambahkan",
        "id_produk": idbaru
    }

@app.get("/api/products/best")
def getProdukTerbaik(kategori: Optional[str] = None, limit: int = 2):
    db = buka_koneksi()
    kursor = db.cursor(dictionary=True)

    where_clause = "WHERE p.kategori = %s" if kategori else ""
    params = [kategori, limit] if kategori else [limit]


    sql = f"""
        SELECT p.*, COALESCE(SUM(dt.kuantitas), 0) AS total_terjual
        FROM produk p
        LEFT JOIN detail_transaksi dt ON p.id = dt.id_produk
        LEFT JOIN transaksi t ON dt.id_transaksi = t.id AND t.status_pembayaran = 'Lunas'
        {where_clause}
        GROUP BY p.id
        ORDER BY total_terjual DESC, p.id DESC
        LIMIT %s
    """
    kursor.execute(sql, tuple(params))
    hasil = kursor.fetchall()

    kursor.close()
    db.close()

    return {"status": "berhasil", "data": hasil}

@app.get("/api/products/{id_produk}")
def getDetailProduk(id_produk: int):
    db = buka_koneksi()
    kursor = db.cursor(dictionary=True)
    kursor.execute("SELECT * FROM produk WHERE id = %s", (id_produk,))
    produk = kursor.fetchone()
    kursor.close()
    db.close()

    if not produk:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")

    return {"status": "berhasil", "data": produk}

@app.put("/api/products/{id_produk}")
def updateProduk(id_produk: int, data: ProdukBaru, admin: dict = Depends(verif_admin)):
    db = buka_koneksi()
    kursor = db.cursor(dictionary=True)

    kursor.execute("SELECT * FROM produk WHERE id=%s", (id_produk,))
    produk_lama = kursor.fetchone()

    if not produk_lama:
        kursor.close()
        db.close()
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")

    nama_baru = data.nama if data.nama is not None else produk_lama["nama_produk"]
    harga_baru = data.harga if data.harga is not None else produk_lama["harga"]
    stok_baru = data.stok if data.stok is not None else produk_lama["stok"]
    kategori_baru = data.kategori if data.kategori is not None else produk_lama["kategori"]
    deskripsi_baru = data.deskripsi if data.deskripsi is not None else produk_lama["deskripsi"]
    gambar_baru = data.image_url if data.image_url is not None else produk_lama["image_url"]

    sql = "UPDATE produk SET nama_produk=%s, harga=%s, stok=%s, kategori=%s, deskripsi=%s, image_url=%s WHERE id=%s"
    values = (nama_baru, harga_baru, stok_baru, kategori_baru, deskripsi_baru, gambar_baru, id_produk)
    kursor.execute(sql, values)
    db.commit()
    kursor.close()
    db.close()

    return {"status": "berhasil", "pesan": "Produk berhasil diperbarui"}

@app.delete("/api/products/{id_produk}")
def deleteProduk(id_produk: int, admin: dict = Depends(verif_admin)):
    db = buka_koneksi()
    kursor = db.cursor()

    try:
        kursor.execute("DELETE FROM produk WHERE id = %s", (id_produk,))
        db.commit()
        terhapus = kursor.rowcount
    except mysql.connector.Error:
        kursor.close()
        db.close()
        raise HTTPException(
            status_code=400,
            detail="Produk tidak dapat dihapus karena sudah tercatat dalam riwayat transaksi."
        )

    kursor.close()
    db.close()

    if terhapus == 0:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")

    return {"status": "berhasil", "pesan": "Produk berhasil dihapus"}


@app.get("/api/admin/pesanan")
def getSemuaPesananAdmin(admin: dict = Depends(verif_admin)):
    db = buka_koneksi()
    kursor = db.cursor(dictionary=True)

    sql_get = """
        SELECT t.*, u.nama AS nama_akun, u.email AS email_akun 
        FROM transaksi t
        LEFT JOIN pengguna u ON t.id_pengguna = u.id
        ORDER BY t.id DESC
    """
    kursor.execute(sql_get)
    daftar_pesanan = kursor.fetchall()

    for pesanan in daftar_pesanan:
        sql_detail = """
            SELECT p.nama_produk, p.kategori, d.kuantitas, d.harga 
            FROM detail_transaksi d 
            INNER JOIN produk p ON d.id_produk = p.id 
            WHERE d.id_transaksi = %s
        """
        kursor.execute(sql_detail, (pesanan["id"],))
        pesanan["detail_barang"] = kursor.fetchall()

    kursor.close()
    db.close()

    return {
        "status": "berhasil",
        "data": daftar_pesanan
    }

@app.post("/api/register")
def userRegister(data : UserRegister):
    db = buka_koneksi()
    kursor = db.cursor(dictionary=True)

    sql_cek = "select * from pengguna where email=%s"
    kursor.execute(sql_cek, (data.email,))
    userExist = kursor.fetchone()
    if userExist:
        kursor.close()
        db.close()
        raise HTTPException(status_code=400, detail="Email Sudah Terdaftar")

    pw_encrypt = acak_pw(data.password)
    
    sql = "insert into pengguna (nama, email, password) values (%s,%s,%s)"
    values = (data.nama, data.email, pw_encrypt)
    kursor.execute(sql, values)
    db.commit()
    kursor.close()
    db.close()

    return {"status" : "berhasil", "pesan" : f"User {data.nama} berhadil didaftarkan"}

@app.post("/api/login")
def userLogin(data : UserLogin):
    db = buka_koneksi()
    kursor = db.cursor(dictionary=True)

    sql = "select * from pengguna where email=%s"
    kursor.execute(sql, (data.email,))
    user = kursor.fetchone()
    kursor.close()
    db.close()

    if not user:
        raise HTTPException(status_code=401, detail="Email atau Password Salah!")

    pw_benar = cek_pw(data.password, user["password"])

    if not pw_benar:
        raise HTTPException(status_code=401, detail="Email atau Password Salah!")

    user_identitas = {"sub" : user["email"], "id" : user["id"], "role" : user["role"]}
    tiket_jwt = buat_jwt(user_identitas)

    return {"status" : "berhasil",
            "pesan" : f"Selamat datang kembali {user['nama']}",
            "access_token" : tiket_jwt,
            "token_type" : "bearer",
            "data_user" : {
                "nama" : user["nama"],
            } }

@app.get("/api/users/cek-email")
def cek_email_pengguna(email: str, user: dict = Depends(verif_tiket)):
    db = buka_koneksi()
    kursor = db.cursor(dictionary=True)

    sql = "SELECT nama, email, no_telp, alamat FROM pengguna WHERE email = %s"
    kursor.execute(sql, (email.strip(),))
    data_user = kursor.fetchone()

    kursor.close()
    db.close()

    if not data_user:
        return {"status": "berhasil", "ditemukan": False, "data": None}

    return {
        "status": "berhasil",
        "ditemukan": True,
        "data": data_user
    }


@app.put("/api/users/profil")
def update_profil_pengguna(data: UpdateProfilUser, user: dict = Depends(verif_tiket)):
    db = buka_koneksi()
    kursor = db.cursor(dictionary=True)

    kursor.execute("SELECT * FROM pengguna WHERE id = %s", (user["id"],))
    user_lama = kursor.fetchone()

    if not user_lama:
        kursor.close()
        db.close()
        raise HTTPException(status_code=404, detail="Pengguna tidak ditemukan")

    telp_kosong = not user_lama.get("no_telp")
    alamat_kosong = not user_lama.get("alamat")

    # Hanya update ke database jika data masih kosong (pembelian pertama) atau dari menu edit profil
    if data.edit_profil or telp_kosong or alamat_kosong:
        nama_baru = data.nama if (data.edit_profil and data.nama) else user_lama["nama"]
        telp_baru = data.no_telp if (data.edit_profil or telp_kosong) and data.no_telp else user_lama["no_telp"]
        alamat_baru = data.alamat if (data.edit_profil or alamat_kosong) and data.alamat else user_lama["alamat"]

        sql = "UPDATE pengguna SET nama = %s, no_telp = %s, alamat = %s WHERE id = %s"
        kursor.execute(sql, (nama_baru, telp_baru, alamat_baru, user["id"]))
        db.commit()

    kursor.close()
    db.close()
    return {"status": "berhasil", "pesan": "Proses data profil selesai"}

@app.get("/api/profil-rahasia")
def openProfil(user : dict = Depends(verif_tiket)):
    return {
        "status" : "berhasil",
        "pesan" : f"Selamat datang di ruang vip, email anda : {user['sub']}",
        "id_pengguna" : user["id"]
    }

@app.post("/api/keranjang")
def addKeranjang(data : ItemKeranjang, user : dict = Depends(verif_tiket)):
    id_user = user["id"]
    db = buka_koneksi()
    kursor = db.cursor()

    sql_cek = "select * from produk where id=%s"
    kursor.execute(sql_cek, (data.id_produk,))
    produk_avail = kursor.fetchone()
    if not produk_avail:
        kursor.close()
        db.close()
        raise HTTPException(status_code=404, detail="Produk Tidak Ditemukan")

    sql_cek_insert = "select * from keranjang where id_produk = %s and id_pengguna=%s"
    kursor.execute(sql_cek_insert,(data.id_produk,id_user))
    keranjang_ada = kursor.fetchone()

    if not keranjang_ada:
        sql = "insert into keranjang (id_pengguna, id_produk, jumlah) values (%s,%s,%s)"
        values = (id_user, data.id_produk, data.jumlah)
        kursor.execute(sql, values)
    else:
        sql_update = "update keranjang set jumlah = jumlah + %s where id_produk = %s and id_pengguna = %s"
        kursor.execute(sql_update,(data.jumlah,data.id_produk, id_user))

    db.commit()
    kursor.close()
    db.close()

    return {"status" : "berhasil", "pesan" : f"Berhasil Menambahkan {data.jumlah} ke Keranjang"}

@app.get("/api/keranjang")
def showKeranjang(user : dict = Depends(verif_tiket)):
    id_user = user['id']
    db = buka_koneksi()
    kursor = db.cursor(dictionary=True)

    sql = """
        SELECT k.id AS id_keranjang, p.id AS id_produk, p.nama_produk, 
               p.harga, p.image_url, p.kategori, k.jumlah, (k.jumlah * p.harga) AS subtotal 
        FROM keranjang k 
        INNER JOIN produk p ON k.id_produk = p.id 
        WHERE k.id_pengguna = %s
    """
    kursor.execute(sql, (id_user,))
    keranjang = kursor.fetchall()

    kursor.close()
    db.close()

    total_harga = sum(i["subtotal"] for i in keranjang)

    return {
        "status": "berhasil",
        "pesan": "Berhasil memuat produk",
        "data": keranjang,
        "total": total_harga
    }

@app.delete("/api/keranjang/{id_keranjang}")
def deleteKeranjang(id_keranjang : int, user : dict = Depends(verif_tiket)):
    user_id = user['id']
    db = buka_koneksi()
    kursor = db.cursor()

    sql = "delete from keranjang where id_pengguna = %s and id = %s"
    kursor.execute(sql, (user_id,id_keranjang))
    db.commit()
    barang_dihapus = kursor.rowcount


    kursor.close()
    db.close()

    if barang_dihapus == 0:
        raise HTTPException(status_code=404, detail="Item tidak ditemukan")

    return {"status" : "berhasil", "pesan" : f"barang di keranjang {id_keranjang} berhasil dihapus dari keranjang"}

@app.post("/api/checkout")
def checkout(data: Checkout, user: dict = Depends(verif_tiket)):
    id_user = user['id']
    db = buka_koneksi()
    kursor = db.cursor(dictionary=True)

    daftar_item_checkout = []

    # Jika Frontend mengirim daftar produk terpilih (dari Beli Sekarang / Checkout Selektif)
    if data.items is not None and len(data.items) > 0:
        for req_item in data.items:
            kursor.execute(
                "SELECT id, nama_produk, harga, stok FROM produk WHERE id = %s",
                (req_item.id_produk,)
            )
            prod = kursor.fetchone()
            if not prod:
                kursor.close()
                db.close()
                raise HTTPException(status_code=404, detail=f"Produk ID {req_item.id_produk} tidak ditemukan")
            if req_item.jumlah > prod["stok"]:
                kursor.close()
                db.close()
                raise HTTPException(status_code=400, detail=f"Stok {prod['nama_produk']} tidak mencukupi")

            daftar_item_checkout.append({
                "id_produk": prod["id"],
                "nama_produk": prod["nama_produk"],
                "jumlah": req_item.jumlah,
                "subtotal": req_item.jumlah * prod["harga"]
            })
    else:
        # Fallback: ambil seluruh isi keranjang jika tidak ada filter item
        sql = """
            SELECT p.id AS id_produk, p.nama_produk, p.stok, k.jumlah, (k.jumlah * p.harga) AS subtotal 
            FROM keranjang k 
            INNER JOIN produk p ON k.id_produk = p.id 
            WHERE k.id_pengguna = %s
        """
        kursor.execute(sql, (id_user,))
        daftar_item_checkout = kursor.fetchall()

        if len(daftar_item_checkout) == 0:
            kursor.close()
            db.close()
            raise HTTPException(status_code=400, detail="Tidak ada produk yang dipilih untuk checkout")

        for a in daftar_item_checkout:
            if a["jumlah"] > a["stok"]:
                kursor.close()
                db.close()
                raise HTTPException(status_code=400, detail=f"Stok {a['nama_produk']} tidak mencukupi")

    total_harga = sum(i["subtotal"] for i in daftar_item_checkout)
    total_akhir = total_harga - data.diskon + data.ongkir
    no_trx = buat_nopesanan(kursor)

    sql_insert = """
        INSERT INTO transaksi (no_pesanan, id_pengguna, total_harga, ongkir, diskon, total_akhir, metode_bayar, alamat_kirim) 
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
    """
    values = (no_trx, id_user, total_harga, data.ongkir, data.diskon, total_akhir, data.metode, data.alamat)
    kursor.execute(sql_insert, values)
    id_pesanan = kursor.lastrowid

    for i in daftar_item_checkout:
        kursor.execute(
            "INSERT INTO detail_transaksi (id_transaksi, id_produk, kuantitas, harga) VALUES (%s, %s, %s, %s)",
            (id_pesanan, i["id_produk"], i["jumlah"], i["subtotal"])
        )
        kursor.execute(
            "UPDATE produk SET stok = stok - %s WHERE id = %s",
            (i["jumlah"], i["id_produk"])
        )
        # Hapus HANYA produk yang ikut di-checkout dari tabel keranjang
        kursor.execute(
            "DELETE FROM keranjang WHERE id_pengguna = %s AND id_produk = %s",
            (id_user, i["id_produk"])
        )

    db.commit()
    kursor.close()
    db.close()

    return {
        "status": "berhasil",
        "pesan": "Produk terpilih berhasil di-checkout",
        "no_pesanan": no_trx,
        "total_akhir": total_akhir
    }

@app.get("/api/pesanan")
def historyTransaksi(user : dict = Depends(verif_tiket)):
    id_user = user['id']
    db = buka_koneksi()
    kursor = db.cursor(dictionary=True)

    sql_get = "select * from transaksi where id_pengguna=%s order by id desc"
    kursor.execute(sql_get,(id_user,))
    daftar_pesanan = kursor.fetchall()

    if not daftar_pesanan:
        kursor.close()
        db.close()
        return {"status" : "berhasil", "pesan" : "belum ada riwayat pesanan", "data" : []}

    hasil_akhir = []
    for pesanan in daftar_pesanan:
        sql_detail= "select p.nama_produk, d.kuantitas, d.harga from detail_transaksi d inner join produk p on d.id_produk = p.id where d.id_transaksi=%s"
        kursor.execute(sql_detail,(pesanan["id"],))
        detail = kursor.fetchall()
        pesanan["detail_barang"] = detail
        hasil_akhir.append(pesanan)
    kursor.close()
    db.close()
    return{
        "status" : "berhasil",
        "pesan" : "berhsail memuat riwayat pesanan",
        "data" : hasil_akhir
    }

@app.put("/api/pesanan/{no_pesanan}/bayar")
def bayar_pesanan(no_pesanan: str, user: dict = Depends(verif_tiket)):
    id_user = user['id']
    db = buka_koneksi()
    kursor = db.cursor(dictionary=True)

    sql_cek = "SELECT * FROM transaksi WHERE no_pesanan = %s AND id_pengguna = %s"
    kursor.execute(sql_cek, (no_pesanan, id_user))
    transaksi = kursor.fetchone()

    if not transaksi:
        kursor.close()
        db.close()
        raise HTTPException(status_code=404, detail="Pesanan tidak ditemukan atau bukan milik Anda")

    if transaksi["status_pembayaran"] == "Lunas":
        kursor.close()
        db.close()
        return {
            "status": "berhasil", 
            "pesan": "Pesanan ini sudah dibayar sebelumnya"
        }

    sql_update = "UPDATE transaksi SET status_pembayaran = %s WHERE no_pesanan = %s"
    kursor.execute(sql_update, ("Lunas", no_pesanan))
    
    db.commit()
    kursor.close()
    db.close()

    return {
        "status": "berhasil",
        "pesan": f"Pembayaran untuk pesanan {no_pesanan} berhasil dikonfirmasi"
    }

@app.post("/api/products/{id_produk}/upload")
def upload_gambar_produk(id_produk: int, file: UploadFile = File(...), admin: dict = Depends(verif_admin)):
    db = buka_koneksi()
    kursor = db.cursor(dictionary=True)
    kursor.execute("SELECT * FROM produk WHERE id = %s", (id_produk,))
    produk = kursor.fetchone()

    if not produk:
        kursor.close()
        db.close()
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")

    nama_file_baru = f"{id_produk}_{file.filename}"
    lokasi_simpan = os.path.join(folder_tujuan, nama_file_baru)

    with open(lokasi_simpan, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    url_gambar = f"/static/images/{nama_file_baru}"
    
    sql_update = "UPDATE produk SET image_url = %s WHERE id = %s"
    kursor.execute(sql_update, (url_gambar, id_produk))
    db.commit()

    kursor.close()
    db.close()

    return {
        "status": "berhasil",
        "pesan": f"Gambar untuk produk {produk['nama_produk']} berhasil diupload",
        "url_gambar": url_gambar
    }


#ENDPOINT
