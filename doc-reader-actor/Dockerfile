FROM apify/actor-python:3.13
# Tesseract OCR with Arabic and English, and Poppler for right-to-left PDF text
USER root
RUN apt-get update \
 && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-ara tesseract-ocr-eng \
      tesseract-ocr-fra tesseract-ocr-urd tesseract-ocr-fas poppler-utils \
 && rm -rf /var/lib/apt/lists/*
# More accurate Tesseract models for Arabic and English, pinned by checksum
COPY install_models.py /tmp/install_models.py
RUN python3 /tmp/install_models.py && rm /tmp/install_models.py
USER myuser
COPY --chown=myuser:myuser requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY --chown=myuser:myuser . ./
ENV OMP_THREAD_LIMIT=1
CMD ["python3", "-m", "src"]
