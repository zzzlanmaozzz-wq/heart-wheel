"""Create an Argon2id admin secret outside the application and web root."""
import argparse
import getpass
import json
import os
import re
import sys
from pathlib import Path

from argon2 import PasswordHasher, Type, extract_parameters


USERNAME = re.compile(r"[A-Za-z0-9_.-]{3,64}")


def create_secret(path, username, password):
    if not USERNAME.fullmatch(username):
        raise ValueError("Use a 3-64 character administrator name (A-Z a-z 0-9 _ . -).")
    if not 16 <= len(password) <= 128 or not password.strip():
        raise ValueError("Use a 16-128 character administrator password.")
    secret = {"username": username, "password_hash": PasswordHasher(type=Type.ID).hash(password)}
    fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    with os.fdopen(fd, "w", encoding="utf8") as f:
        json.dump(secret, f)
        f.write("\n")


def load_secret(path):
    try:
        blob = json.loads(Path(path).read_text(encoding="utf8"))
        name, hashed = blob["username"], blob["password_hash"]
        if USERNAME.fullmatch(name) and extract_parameters(hashed).type == Type.ID:
            return name, hashed
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        pass
    raise RuntimeError("Missing or invalid administrator secret")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("username")
    parser.add_argument("path", type=Path, help="New secret file in a private directory")
    parser.add_argument("--stdin", action="store_true", help="Read one password line from stdin")
    args = parser.parse_args()
    if args.stdin:
        password = sys.stdin.readline().rstrip("\r\n")
    else:
        password = getpass.getpass("Administrator password: ")
        if password != getpass.getpass("Repeat password: "):
            parser.error("Passwords differ")
    try:
        create_secret(args.path, args.username, password)
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
