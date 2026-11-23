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

folder_tujuan = "static/images"
if not os.path.exists(folder_tujuan):
        os.makedirs(folder_tujuan)
app.mount("/static", StaticFiles(directory="static"), name="static")

def buka_koneksi():
    koneksi = mysql.connector.connect(
        host="localhost",
        user="root",
        password="",
        database="projek_pkk"
    )
    return koneksi
#DECLARE PARAM & FUNCTION


#PYDANTIC CLASS
class ProdukBaru(BaseModel):
    nama : Optional[str] = None
    harga : Optional[int] = None
    stok : Optional[int] = None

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
#PYDANTIC CLASS


#ENDPOINT
@app.get("/api/products")
def getAllProduk(search: Optional[str] = None):
    db = buka_koneksi()
    kursor = db.cursor(dictionary=True)

    if search is not None:
        sql_search = "select * from produk where nama_produk like %s"
        cari = f"%{search}%"
        kursor.execute(sql_search, (cari,))
    else:
        kursor.execute("select * from produk")

    hasil = kursor.fetchall()
    kursor.close()
    db.close()

    return {"status" : "berhasil", "jumlah_ditemukan" : len(hasil) ,"data" : hasil}

@app.post("/api/products")
def addProduk(data : ProdukBaru, admin : dict=Depends(verif_admin)):
    db = buka_koneksi()
    kursor = db.cursor()
    sql = "insert into produk (nama_produk, harga, stok) values (%s,%s,%s)"
    values = (data.nama, data.harga, data.stok)
    kursor.execute(sql,values)
    db.commit()
    kursor.close()
    db.close()

    return {"status" : "berhasil", "pesan" : f"produk {data.nama} berhasil ditambahkan"}

@app.put("/api/products/{id_produk}")
def updateProduk(id_produk : int, data : ProdukBaru, admin : dict=Depends(verif_admin)):
    db = buka_koneksi()
    kursor = db.cursor(dictionary=True)

    kursor.execute("select * from produk where id=%s", (id_produk,))
    produk_lama = kursor.fetchone()

    if not produk_lama:
        kursor.close()
        db.close()
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")

    nama_baru = data.nama if data.nama is not None else produk_lama["nama_produk"]
    harga_baru = data.harga if data.harga is not None else produk_lama["harga"]
    stok_baru = data.stok if data.stok is not None else produk_lama["stok"]

    sql = "update produk set nama_produk=%s, harga=%s, stok=%s where id=%s"
    values = (nama_baru,harga_baru,stok_baru,id_produk)
    kursor.execute(sql, values)
    db.commit()
    if kursor.rowcount == 0:
        return {"status" : "gagal", "pesan" : "gagal euy"}
    kursor.close()
    db.close()

    return {"status" : "berhasil", "pesan" : "berhasil euyy"}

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
        sql_update = "update keranjang set jumlah = jumlah + %s where id_produk = %s"
        kursor.execute(sql_update,(data.jumlah,data.id_produk))

    db.commit()
    kursor.close()
    db.close()

    return {"status" : "berhasil", "pesan" : f"Berhasil Menambahkan {data.jumlah} ke Keranjang"}

@app.get("/api/keranjang")
def showKeranjang(user : dict = Depends(verif_tiket)):
    id_user = user['id']
    db = buka_koneksi()
    kursor = db.cursor(dictionary=True)

    sql = "select k.id as id_keranjang, p.id as id_produk, p.nama_produk, k.jumlah, (k.jumlah * p.harga) as subtotal from keranjang k inner join produk p on k.id_produk = p.id where k.id_pengguna = %s"
    kursor.execute(sql, (id_user,))
    keranjang = kursor.fetchall()

    kursor.close()
    db.close()

    total_harga = 0
    for i in keranjang:
        total_harga += i["subtotal"]

    return{"status" : "berhasil", "pesan" : "Berhasil memuat produk", "data" : keranjang, "total" : total_harga}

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
def checkout(data : Checkout, user : dict = Depends(verif_tiket)):
    id_user = user['id']
    db = buka_koneksi()
    kursor = db.cursor(dictionary=True)

    sql_user = "select * from pengguna where id=%s"
    kursor.execute(sql_user,(id_user,))
    pengguna = kursor.fetchone()

    sql = "select k.id as id_keranjang, p.id as id_produk, p.nama_produk, p.stok, k.jumlah, (k.jumlah * p.harga) as subtotal from keranjang k inner join produk p on k.id_produk = p.id where k.id_pengguna = %s"
    kursor.execute(sql, (id_user,))
    keranjang = kursor.fetchall()
    keranjang_ada = kursor.rowcount

    if keranjang_ada == 0:
        kursor.close()
        db.close()
        raise HTTPException(status_code=404, detail="Keranjang kosong")

    for a in keranjang:
        if a["jumlah"] > a["stok"]:
            raise HTTPException(status_code=400, detail="Stok tidak mencukupi")
    
    total_harga = 0
    for i in keranjang:
        total_harga += i["subtotal"]

    sql_insert = "insert into transaksi(no_pesanan, id_pengguna, total_harga, ongkir, diskon, total_akhir, metode_bayar, alamat_kirim) values (%s,%s,%s,%s,%s,%s,%s,%s)"
    values = (buat_nopesanan(kursor), id_user, total_harga, data.ongkir, data.diskon, (total_harga-data.diskon+data.ongkir), data.metode, data.alamat)
    kursor.execute(sql_insert, values)
    id_pesanan = kursor.lastrowid

    for i in keranjang:
        sql_insertt = "insert into detail_transaksi(id_transaksi, id_produk, kuantitas, harga) values (%s,%s,%s,%s)"
        valuess = (id_pesanan,i["id_produk"], i["jumlah"], i["subtotal"])
        kursor.execute(sql_insertt,valuess)

        sql_update = "update produk set stok = stok - %s where id =%s"
        kursor.execute(sql_update,(i["jumlah"],i["id_produk"]))

    sql_delete = "delete from keranjang where id_pengguna =%s"
    kursor.execute(sql_delete,(id_user,))
    db.commit()

    kursor.close()
    db.close()
    return {"status" : "berhasil", "pesan" : "Produk di keranjang anda berhasil di checkout"}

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

    sql_update = "UPDATE transaksi SET status_pembayaran = %gits WHERE no_pesanan = %s"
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
