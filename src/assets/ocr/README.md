# Screen text reader

`screen-text.onnx` is PP-OCRv6 small (recognition) from PaddleOCR, Apache License 2.0,
taken from the `rapidocr` 3.10.1 package. Its large layers were stored as 8-bit numbers
to bring the download from 21 MB to 8 MB. `letters.txt` is the model's own letter list.

It runs on the viewer's device (`src/lib/ocr.worker.js`); no picture leaves it.
