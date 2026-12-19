
#!/bin/bash

# Scénario de test complet de l'API
# Serveur lancé sur le port 8080

B="http://localhost:8080/api/cours"

J="Content-Type: application/json"
P="Content-Type: application/json-patch+json"

t() {
    echo
    echo "### $1"
    shift
    "$@"
    echo
}

t "T01 GET liste initiale" curl -si "$B"

t "T02 POST création" curl -si -X POST "$B" -H "$J" -d '{
    "titre":"Architecture Logicielle",
    "enseignant":"Dr. Somda",
    "volumeHoraire":24,
    "actif":true
}'

t "T03 GET liste" curl -si "$B"

t "T04 GET /1" curl -si "$B/1"

t "T05 PUT /1 complet" curl -si -X PUT "$B/1" -H "$J" -d '{
    "id":1,
    "titre":"Services Web Avancés",
    "enseignant":"Dr. Somda",
    "volumeHoraire":36,
    "actif":true
}'

t "T06 PUT /1 rejoué (idempotence)" curl -si -X PUT "$B/1" -H "$J" -d '{
    "id":1,
    "titre":"Services Web Avancés",
    "enseignant":"Dr. Somda",
    "volumeHoraire":36,
    "actif":true
}'

t "T07 PUT incomplet" curl -si -X PUT "$B/1" -H "$J" -d '{
    "titre":"Seul le titre"
}'

t "T08 PATCH JSON Patch" curl -si -X PATCH "$B/1" -H "$P" -d '[
    {"op":"replace","path":"/volumeHoraire","value":40},
    {"op":"replace","path":"/actif","value":false}
]'

t "T09 PATCH rejoué" curl -si -X PATCH "$B/1" -H "$P" -d '[
    {"op":"replace","path":"/volumeHoraire","value":40},
    {"op":"replace","path":"/actif","value":false}
]'

t "T10 PATCH mauvais content-type" curl -si -X PATCH "$B/1" -H "$J" -d '[
    {"op":"replace","path":"/volumeHoraire","value":40}
]'

t "T11 PATCH op invalide" curl -si -X PATCH "$B/1" -H "$P" -d '[
    {"op":"modifier","path":"/volumeHoraire","value":40}
]'

t "T12 PATCH test échoue" curl -si -X PATCH "$B/1" -H "$P" -d '[
    {"op":"test","path":"/volumeHoraire","value":99},
    {"op":"replace","path":"/actif","value":true}
]'

t "T13 PATCH chemin inexistant" curl -si -X PATCH "$B/1" -H "$P" -d '[
    {"op":"replace","path":"/salle","value":"A1"}
]'

t "T14 PATCH volume négatif" curl -si -X PATCH "$B/1" -H "$P" -d '[
    {"op":"replace","path":"/volumeHoraire","value":-5}
]'

t "T15 PATCH id" curl -si -X PATCH "$B/1" -H "$P" -d '[
    {"op":"replace","path":"/id","value":99}
]'

t "T16 GET /1 après échecs (atomicité)" curl -si "$B/1"

t "T17 GET /999" curl -si "$B/999"

t "T18 JSON invalide" curl -si -X POST "$B" -H "$J" -d '{"titre":"Test","enseignant":}'

t "T19 POST volume 0" curl -si -X POST "$B" -H "$J" -d '{
    "titre":"X",
    "enseignant":"Y",
    "volumeHoraire":0,
    "actif":true
}'

t "T20 POST sans content-type" curl -si -X POST "$B" -d 'x'

t "T21 DELETE /2" curl -si -X DELETE "$B/2"

t "T22 DELETE /2 rejoué" curl -si -X DELETE "$B/2"

t "T23 GET /2 après suppression" curl -si "$B/2"

curl -s -X POST "$B" -H "$J" -d '{
    "titre":"Cours C",
    "enseignant":"Dr. Somda",
    "volumeHoraire":20,
    "actif":true
}' >/dev/null

curl -s -X POST "$B" -H "$J" -d '{
    "titre":"Cours D",
    "enseignant":"Dr. Somda",
    "volumeHoraire":15,
    "actif":false
}' >/dev/null

t "T24 pagination (page 2, taille 2)" curl -si "$B?page=2&size=2"

t "T25 pagination invalide" curl -si "$B?page=0&size=1000"

t "T26 route inconnue" curl -si http://localhost:8080/api/etudiants
