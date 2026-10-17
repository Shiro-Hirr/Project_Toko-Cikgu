from fastapi import FastAPI, HTTPException, Depends
from fastapi.security import OAuth2PasswordBearer
from fastapi.middleware.cors import CORSMiddleware
import mysql.connector
from pydantic import BaseModel, Field
import bcrypt
import jwt
from datetime import datetime, timedelta

SECRET_KEY = "rahasia_dagang_toko_cikgu_hehe"
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/login")
ALGORITHM = "HS256"
WAKTU_KADALUARSA = 120

def verif_tiket(token : str = Depends(oauth2_scheme)):
    try :
        payload = jwt.decode(token, SECRET_KEY, algorithms=ALGORITHM)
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

    return {"status" : "berhasil", "pesan" : "User {data.nama} berhadil didaftarkan"}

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
            "pesan" : "Selamat datang kembali {user['nama']}",
            "acces_token" : tiket_jwt,
            "token_type" : "bearer",
            "data_user" : {
                "nama" : user["nama"],
            } }

@app.get("/api/profil-rahasia")
def openProfil(pengguna : dict = Depends(verif_tiket)):
    return {
        "status" : "berhasil",
        "pesan" : "Selamat datang di ruang vip, email anda : {pengguna['sub']}",
        "id_pengguna" : pengguna["id"]
    }