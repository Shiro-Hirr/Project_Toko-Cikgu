from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import mysql.connector
from pydantic import BaseModel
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