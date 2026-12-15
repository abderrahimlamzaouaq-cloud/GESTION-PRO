# GESTION PRO — prototype Face ID isolé

Ce moteur est un prototype technique séparé de l'application principale.
Il utilise OpenCV YuNet pour détecter un visage et SFace pour produire un
gabarit numérique de 128 valeurs.

## Modèles attendus

Placer les deux modèles ONNX dans `models/` :

- `face_detection_yunet_2023mar.onnx` — OpenCV Zoo, licence MIT.
- `face_recognition_sface_2021dec.onnx` — OpenCV Zoo, licence Apache 2.0.

Les fichiers LICENSE des deux répertoires OpenCV Zoo doivent accompagner
toute distribution du modèle. Voir les README officiels OpenCV Zoo.

## Interface standard entrée/sortie

Le programme lit une seule requête JSON sur stdin et renvoie un JSON sur stdout.
Les images sont envoyées en base64 uniquement en mémoire. Le programme ne
sauvegarde aucune image.

Actions prévues :
- `extract` : retourne un embedding pour une image contenant un seul visage.
- `compare` : compare un visage détecté avec un embedding de référence.

Le seuil cosine initial (0.363) est celui indiqué dans l'exemple SFace
d'OpenCV Zoo. Il doit être calibré avec des essais réels avant toute utilisation
comme moyen de connexion.

## Limites importantes

- Ce prototype ne réalise PAS de détection de vivacité (anti-photo / anti-vidéo).
- Un score facial n'est pas une preuve suffisante d'identité à lui seul.
- Ne pas activer ce prototype pour la connexion réelle avant tests Windows,
  tests de faux positifs/faux rejets, contrôle de vivacité et revue de sécurité.
- Les gabarits biométriques doivent rester chiffrés dans le coffre local existant.
- L'inscription et la suppression doivent être réservées à un utilisateur
  autorisé ; ne jamais autoriser un renderer non authentifié à remplacer un gabarit.

Ce prototype n'est pas encore relié à l'interface GESTION PRO.
