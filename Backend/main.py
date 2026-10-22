#IMPORT PROT AN
from fastapi import FastAPI, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
import mysql.connector
from pydantic import BaseModel, Field
import bcrypt
import jwt
from datetime import datetime, timedelta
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
    
def buat_jwt(data_user : dict):
    data_encode = data_user.copy()
    waktu_exp = datetime.utcnow() + timedelta(minutes=WAKTU_KADALUARSA)
    data_encode.update({"exp" : waktu_exp})
    tiket = jwt.encode(data_encode, SECRET_KEY, algorithm=ALGORITHM)
    return tiket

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
    nama : str
    harga : int
    stok : int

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
#PYDANTIC CLASS


#ENDPOINT
@app.get("/api/products")
def getAllProduk():
    db = buka_koneksi()
    kursor = db.cursor(dictionary=True)
    kursor.execute("select * from produk")
    hasil = kursor.fetchall()
    kursor.close()
    db.close()

    return {"status" : "berhasil", "data" : hasil}

@app.post("/api/products")
def addProduk(data : ProdukBaru):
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
def updateProduk(id_produk : int, data : ProdukBaru):
    db = buka_koneksi()
    kursor = db.cursor()
    sql = "update produk set nama_produk=%s, harga=%s, stok=%s where id=%s"
    values = (data.nama,data.harga,data.stok,id_produk)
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

    user_identitas = {"sub" : user["email"], "id" : user["id"]}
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

    sql = "insert into keranjang (id_pengguna, id_produk, jumlah) values (%s,%s,%s)"
    values = (id_user, data.id_produk, data.jumlah)
    kursor.execute(sql, values)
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


#ENDPOINT
