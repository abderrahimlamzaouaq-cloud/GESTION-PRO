# GESTION PRO — prototype Face ID hors ligne

Le helper Windows extrait un gabarit numérique de 128 valeurs avec OpenCV YuNet et SFace. L'application conserve uniquement ce gabarit, chiffré par Electron safeStorage dans le coffre local par Login GESTION PRO. Les images de la caméra ne sont pas sauvegardées.

## Modèles attendus

Le workflow Windows télécharge les modèles ONNX OpenCV Zoo dans `models/` avant de compiler le helper :
- `face_detection_yunet_2023mar.onnx`
- `face_recognition_sface_2021dec.onnx`

Conserver les notices et licences OpenCV Zoo avec les modèles distribués. La licence logicielle du dépôt ne constitue pas à elle seule une garantie de provenance ou de droits commerciaux sur les données d'entraînement des modèles.

## Inscription

Dans Paramètre → Utilisateurs → Modifier, ADMIN peut ouvrir la caméra puis cliquer sur Enregistrer Face ID. Le helper détecte un seul visage et renvoie un embedding SFace ; Electron chiffre ensuite le gabarit. L'inscription ne constitue pas encore une authentification.

## Limites de sécurité

- La comparaison n'authentifie volontairement personne : le seuil n'est pas calibré.
- Aucune détection de vivacité (anti-photo / anti-vidéo) n'est implémentée.
- Ne pas activer Face ID comme méthode de connexion avant calibration, tests multi-personnes, tests de faux positifs/faux rejets, tests anti-usurpation et revue de sécurité.
- Le mot de passe reste la méthode de connexion utilisable.
- La caméra fournit une image temporaire en mémoire ; aucune photo n'est écrite sur disque.
