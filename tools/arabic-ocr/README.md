# Arabic number reader: training code

Builds `doc-reader-actor/src/models/arabic_numbers.onnx`, the small network (about 190k
weights, 0.8 MB) that reads ٠-٩ in scanned Arabic lines. Tesseract's Arabic models do not know
these digits.

- Training data is synthetic: lines of random words and numbers drawn in free fonts, then
  blurred, rotated, compressed and noised. No customer documents are used.
- Amiri, Noto Naskh Arabic, Cairo and Almarai are never trained on; they measure how well it
  copes with unseen fonts.
- `gen.py` draws lines, `pool.py SEED COUNT tr|ho` writes a pool, `train.py EPOCHS [start.pt]`
  trains, `export.py` writes the ONNX file.
- Needs: `torch onnx onnxruntime pillow fonttools numpy`, `fonts.json` (two lists of font files:
  training, held out) and `words.txt` (one Arabic word per line; we used the word list
  inside Tesseract's `ara.traineddata`, extracted with `combine_tessdata` and `dawg2wordlist`).

The shipped model was trained in three rounds (5, 4 and 3 epochs of 52,000 fresh lines). Rounds
two and three added full stops next to numbers, then round amounts such as ٩١٠٬٠٠٠.
