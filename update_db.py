import sqlite3
import os

print("Current directory:", os.getcwd())

conn = sqlite3.connect("./accounting.db")
cur = conn.cursor()

cur.execute("PRAGMA table_info(parties)")
print("Before:", cur.fetchall())

commands = [
    "ALTER TABLE parties ADD COLUMN phone TEXT",
    "ALTER TABLE parties ADD COLUMN email TEXT",
    "ALTER TABLE parties ADD COLUMN billing_address TEXT",
    "ALTER TABLE parties ADD COLUMN shipping_address TEXT",
    "ALTER TABLE parties ADD COLUMN city TEXT",
    "ALTER TABLE parties ADD COLUMN state TEXT",
    "ALTER TABLE parties ADD COLUMN country TEXT",
    "ALTER TABLE parties ADD COLUMN pincode TEXT",
    "ALTER TABLE parties ADD COLUMN pan TEXT",
    "ALTER TABLE parties ADD COLUMN notes TEXT",
]

for cmd in commands:
    try:
        cur.execute(cmd)
        print("✔", cmd)
    except Exception as e:
        print("❌", e)

conn.commit()

cur.execute("PRAGMA table_info(parties)")
print("After:", cur.fetchall())

conn.close()