"""Validate the existing DEV account without exposing credentials to argv or logs."""
import getpass
import subprocess
import sys
import warnings
from pathlib import Path

if not sys.stdin.isatty():
    sys.exit("Execute em um terminal interativo para digitar a senha de forma oculta.")
root = Path(__file__).resolve().parents[1]
username = "coordenacao.geral"
volunteer_id = "b9f3d13c-ba0d-4ef0-bd00-53f801e835ff"
command = ["npm", "run", "account", "--"]
status = subprocess.run(command + ["status", username, volunteer_id], cwd=root, check=False)
if status.returncode:
    sys.exit(status.returncode)
try:
    with warnings.catch_warnings():
        warnings.simplefilter("error", getpass.GetPassWarning)
        password = getpass.getpass("Senha atual (entrada oculta): ")
    result = subprocess.run(command + ["verify", username, volunteer_id],
                            cwd=root, input=password, text=True, check=False)
    password = ""
    sys.exit(result.returncode)
except (EOFError, KeyboardInterrupt, getpass.GetPassWarning):
    sys.exit("Verificação cancelada; nenhuma senha foi exibida.")
