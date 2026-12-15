import base64
import json
import sys
from pathlib import Path

import cv2
import numpy as np


def fail(message):
    print(json.dumps({"success": False, "message": message}, ensure_ascii=False))
    raise SystemExit(0)


def decode_image(value):
    if not isinstance(value, str) or not value:
        raise ValueError("Image manquante.")
    try:
        raw = base64.b64decode(value, validate=True)
        if not raw or len(raw) > 8 * 1024 * 1024:
            raise ValueError("Image trop volumineuse (maximum 8 Mo).")
        image = cv2.imdecode(np.frombuffer(raw, dtype=np.uint8), cv2.IMREAD_COLOR)
    except Exception as exc:
        raise ValueError("Image invalide.") from exc
    if image is None or image.size == 0:
        raise ValueError("Impossible de lire l’image.")
    height, width = image.shape[:2]
    if width < 160 or height < 160 or width > 1920 or height > 1920:
        raise ValueError("Dimensions de l’image non prises en charge.")
    return image


def normalize(vector):
    vector = np.asarray(vector, dtype=np.float32).reshape(-1)
    norm = float(np.linalg.norm(vector))
    if not np.isfinite(norm) or norm < 1e-8:
        raise ValueError("Gabarit facial invalide.")
    return vector / norm


def extract_embedding(image, detector, recognizer):
    height, width = image.shape[:2]
    detector.setInputSize((width, height))
    _, faces = detector.detect(image)
    if faces is None or len(faces) == 0:
        raise ValueError("Aucun visage détecté. Placez votre visage face à la caméra.")
    if len(faces) != 1:
        raise ValueError("Un seul visage doit être visible dans la caméra.")
    face = faces[0]
    if float(face[-1]) < 0.85:
        raise ValueError("Visage trop difficile à détecter. Améliorez l’éclairage.")
    aligned = recognizer.alignCrop(image, face)
    return normalize(recognizer.feature(aligned)).tolist()


def main():
    # PyInstaller extracts bundled resources into _MEIPASS; source runs use this file folder.\n    root = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))\n    yunet_path = root / "models" / "face_detection_yunet_2023mar.onnx"\n    sface_path = root / "models" / "face_recognition_sface_2021dec.onnx"
    if not yunet_path.is_file() or not sface_path.is_file():
        fail("Les modèles Face ID ne sont pas installés.")

    try:
        request = json.load(sys.stdin)
        if not isinstance(request, dict):
            raise ValueError("Requête invalide.")
        action = request.get("action")
        detector = cv2.FaceDetectorYN.create(
            str(yunet_path), "", (320, 320), 0.85, 0.30, 5000
        )
        recognizer = cv2.FaceRecognizerSF.create(str(sface_path), "")

        if action == "extract":
            image = decode_image(request.get("image"))
            embedding = extract_embedding(image, detector, recognizer)
            print(json.dumps({
                "success": True,
                "version": 1,
                "algorithm": "opencv-sface-128",
                "embedding": embedding
            }))
            return

        if action == "compare":
            image = decode_image(request.get("image"))
            reference = normalize(request.get("reference", []))
            if reference.size != 128:
                raise ValueError("Gabarit de référence invalide.")
            observed = normalize(extract_embedding(image, detector, recognizer))
            score = float(np.dot(reference, observed))
            # Fail closed: do not authenticate until a threshold is calibrated
            # on representative local data and spoof/liveness tests are complete.
            print(json.dumps({
                "success": True,
                "similarity": round(score, 4),
                "decision": "UNSET_THRESHOLD",
                "authenticated": False
            }))
            return

        raise ValueError("Action Face ID inconnue.")
    except Exception as exc:
        fail(str(exc) or "Erreur Face ID.")


if __name__ == "__main__":
    main()
