# Richiede: pip install rembg pillow
# Istruzioni: Metti questo script nella cartella dove hai le immagini JPEG e lancialo.

from rembg import remove
from PIL import Image
import os
from pathlib import Path

# Configurazione
input_folder = './'  # La cartella corrente
output_folder = './processed_pngs' # Dove salverà i file puliti

# Crea la cartella di output se non esiste
Path(output_folder).mkdir(parents=True, exist_ok=True)

# Loop su tutti i file nella cartella
for filename in os.listdir(input_folder):
    if filename.lower().endswith(('.jpg', '.jpeg')):
        print(f"Sto elaborando: {filename}...")
        
        # Percorsi file
        input_path = os.path.join(input_folder, filename)
        # Cambia estensione in .png
        output_filename = os.path.splitext(filename)[0] + ".png"
        output_path = os.path.join(output_folder, output_filename)
        
        # Magia: Rimuovi sfondo
        try:
            with open(input_path, 'rb') as i:
                with open(output_path, 'wb') as o:
                    input_image = i.read()
                    output_image = remove(input_image)
                    o.write(output_image)
            print(f" -> Fatto! Salvato in {output_filename}")
        except Exception as e:
            print(f"Errore su {filename}: {e}")

print("Tutto finito. Controlla la cartella 'processed_pngs'.")