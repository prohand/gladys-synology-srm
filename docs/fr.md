# Synology SRM

Connectez votre routeur Synology (SRM : RT1900ac, RT2600ac, MR2200ac, RT6600ax, WRX560…) à Gladys : sachez quels appareils sont connectés à votre réseau — et donc qui est à la maison —, suivez le débit du routeur et l'état de votre connexion Internet. Tout reste sur votre réseau local : pas de cloud, pas de compte Synology.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **Synology SRM** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** de l'intégration :

| Champ                              | Que saisir                                                                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Adresse du routeur                 | Adresse IP ou nom du routeur, par exemple `192.168.1.1`.                                                                              |
| Port                               | `8001` en HTTPS (par défaut), `8000` en HTTP.                                                                                         |
| Compte administrateur              | Un compte SRM avec les droits d'administrateur, `admin` par défaut.                                                                   |
| Mot de passe                       | Son mot de passe.                                                                                                                     |
| Utiliser HTTPS                     | Activé par défaut.                                                                                                                    |
| Vérifier le certificat             | Laissez-le désactivé avec le certificat auto-signé fourni par SRM ; activez-le si vous avez installé un certificat reconnu.           |
| Intervalle de rafraîchissement (s) | Fréquence de lecture du routeur : 60 s par défaut, 30 s minimum.                                                                      |
| Délai de déconnexion (s)           | Durée hors ligne avant que Gladys considère un appareil comme parti (180 s par défaut) : les téléphones mettent leur Wi-Fi en veille. |

Enregistrez, puis cliquez sur **Tester la connexion** : le message indique le modèle du routeur et le nombre d'appareils connectés.

Bon à savoir :

- Le compte doit être **administrateur** de SRM, et la **validation en deux étapes doit être désactivée** pour ce compte.
- Gladys doit joindre le routeur sur le port choisi : depuis votre réseau local, c'est le cas par défaut.

## Appareils

Ouvrez l'onglet **Découverte** (ou cliquez sur **Scanner**) : Gladys liste

- **le routeur**, avec sa connexion Internet (oui/non), ses débits en réception et en envoi (Mbit/s, trafic total du routeur) et le nombre d'appareils connectés ;
- **chaque appareil connu du routeur** (téléphones, ordinateurs, télévisions…), nommé d'après le nom qu'il annonce sur le réseau, avec une fonctionnalité de présence **Connecté**.

Ajoutez le routeur et les appareils à suivre, typiquement les téléphones de la famille : leur présence indique qui est à la maison. Les autres appareils restent dans la liste sans charger Gladys.

## Scènes et tableaux de bord

**Déclencheurs de scène**

- **Appareil connecté au routeur** : un appareil rejoint le réseau (un téléphone qui rentre). Filtre sur un appareil ; la scène reçoit son nom, son adresse MAC et son adresse IP.
- **Appareil déconnecté du routeur** : un appareil est resté hors ligne plus longtemps que le délai de déconnexion. Même filtre et mêmes variables.
- **Nouvel appareil sur le réseau** : le routeur voit un appareil jamais vu auparavant (un invité, un intrus…). La scène reçoit son nom, son adresse MAC et son adresse IP.
- **Connexion Internet modifiée** : la connexion Internet du routeur tombe ou revient. Filtre sur le nouvel état.

**Actions de scène**

- **Lire le routeur** : lit le routeur tout de suite et transmet aux actions suivantes le nombre d'appareils connectés, l'état d'Internet et les débits en réception et en envoi.
- **Vérifier un appareil** : indique si un appareil choisi est connecté en ce moment (`connected`), avec son adresse IP.

**Widget de tableau de bord**

- **Routeur Synology** : débits en réception et en envoi, nombre d'appareils connectés, liste des appareils connectés (Wi-Fi ou filaire), état d'Internet, charge du processeur et de la mémoire du routeur, et un bouton **Actualiser**.

Les fonctionnalités des appareils (présence, débit, Internet) servent aussi dans les déclencheurs de scène et les widgets standard de Gladys.

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-synology-srm/issues).
