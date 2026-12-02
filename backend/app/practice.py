"""Questões de lacuna próprias, vinculadas ao currículo versionado."""

from collections import defaultdict
from dataclasses import dataclass


@dataclass(frozen=True)
class Exercise:
    code: str
    topic: str
    sentence: str
    options: tuple[str, ...]
    answer: int
    explanation: str


# Os códigos fazem parte do histórico. Uma alteração de enunciado ou gabarito exige novo código.
GERMAN_PRACTICE = (
    Exercise(
        "gender-1",
        "genero",
        "___ Auto ist neu.",
        ("Der", "Die", "Das"),
        2,
        "Auto tem gênero neutro. O artigo definido no nominativo é das.",
    ),
    Exercise(
        "gender-2",
        "genero",
        "___ Frau wohnt hier.",
        ("Die", "Das", "Der"),
        0,
        "Frau tem gênero feminino. Use die no nominativo singular.",
    ),
    Exercise(
        "article-1",
        "artigos-definidos",
        "___ Zug kommt gleich.",
        ("Das", "Der", "Die"),
        1,
        "Zug é masculino. Use der quando Zug é o sujeito.",
    ),
    Exercise(
        "article-2",
        "artigos-definidos",
        "___ Kind schläft.",
        ("Das", "Der", "Den"),
        0,
        "Kind é neutro. Use das com o sujeito neutro no singular.",
    ),
    Exercise(
        "subject-1",
        "nominativo",
        "___ Hund wartet.",
        ("Den", "Dem", "Der"),
        2,
        "O cachorro é o sujeito de wartet e fica no nominativo.",
    ),
    Exercise(
        "object-1",
        "acusativo",
        "Ich sehe ___ Bahnhof.",
        ("der", "den", "dem"),
        1,
        "Bahnhof é o objeto direto masculino. O artigo no acusativo é den.",
    ),
    Exercise(
        "dative-1",
        "dativo",
        "Ich helfe ___ Mann.",
        ("der", "den", "dem"),
        2,
        "Helfen pede dativo. Mann é masculino e recebe o artigo dem.",
    ),
    Exercise(
        "dative-2",
        "dativo",
        "Sie dankt ___ Lehrerin.",
        ("die", "der", "dem"),
        1,
        "Danken pede dativo. Lehrerin é feminino e recebe o artigo der.",
    ),
    Exercise(
        "with-1",
        "mit-dativo",
        "Ich fahre mit ___ Zug.",
        ("den", "dem", "der"),
        1,
        "Mit pede dativo. Zug é masculino e fica com dem.",
    ),
    Exercise(
        "with-2",
        "mit-dativo",
        "Wir sprechen mit ___ Lehrerin.",
        ("der", "die", "das"),
        0,
        "Mit pede dativo. O artigo do feminino singular no dativo é der.",
    ),
    Exercise(
        "pronoun-1",
        "pronomes-sujeito",
        "___ lerne Deutsch. (eu)",
        ("Du", "Ich", "Er"),
        1,
        "Ich é o pronome do sujeito para a primeira pessoa do singular.",
    ),
    Exercise(
        "present-1",
        "presente-regular",
        "Ich ___ Deutsch.",
        ("lernt", "lernen", "lerne"),
        2,
        "No presente, a primeira pessoa singular de lernen tem a forma lerne.",
    ),
    Exercise(
        "order-1",
        "verbo-segunda-posicao",
        "Heute ___ ich Deutsch.",
        ("lerne", "lernen", "lernt"),
        0,
        "Na oração declarativa principal, o verbo finito vem após Heute, na segunda posição.",
    ),
    Exercise(
        "order-2",
        "verbo-segunda-posicao",
        "Am Abend ___ sie Musik. (singular)",
        ("hören", "hört", "höre"),
        1,
        "Am Abend forma um constituinte. O verbo finito hört ocupa a segunda posição.",
    ),
    Exercise(
        "coordinate-1",
        "coordenacao",
        "Ich lerne und du ___.",
        ("liest", "lesen", "lese"),
        0,
        "Und coordena duas orações. A segunda mantém sujeito du e verbo finito liest.",
    ),
    Exercise(
        "because-1",
        "subordinacao-weil",
        "Ich bleibe hier, weil der Zug spät ___.",
        ("kommen", "komme", "kommt"),
        2,
        "Na construção com weil, o verbo finito kommt fica no fim da subordinada.",
    ),
    Exercise(
        "because-2",
        "subordinacao-weil",
        "Es ist ruhig, weil die Kinder ___.",
        ("schlafen", "schläft", "schlafe"),
        0,
        "O sujeito plural pede schlafen e weil leva o verbo finito ao fim da subordinada.",
    ),
)

EXERCISES = {exercise.code: exercise for exercise in GERMAN_PRACTICE}
BY_TOPIC: dict[str, list[Exercise]] = defaultdict(list)
for exercise in GERMAN_PRACTICE:
    BY_TOPIC[exercise.topic].append(exercise)
