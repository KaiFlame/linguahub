"""Valida e importa a curadoria JSON pela role de migração."""

import argparse
import sys
from datetime import date
from pathlib import Path
from typing import Annotated, Literal
from unicodedata import normalize
from urllib.parse import urlsplit
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from sqlalchemy import text

from app.contracts import LanguageCode
from app.database import get_engine

Slug = Annotated[str, StringConstraints(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$", max_length=80)]
Short = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class Source(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    code: Slug
    title: Short
    author: Short
    institution: Short
    url: Short
    license: Short
    license_url: Short
    edition: Short
    accessed_on: date
    adaptation: Short


class CuratedTopic(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    slug: Slug
    title: Annotated[str, StringConstraints(min_length=1, max_length=160)]
    category: Short
    pilot_band: Literal["A1", "A2"]
    competency_code: Slug
    section: Short
    section_url: Short
    objective: Short
    rule: Annotated[str, StringConstraints(min_length=1, max_length=1500)]
    examples: Short
    prerequisites: list[Slug] = Field(max_length=10)
    editorial_status: Literal["pending_review"]


def validate_graph(graph: dict[str, list[str]]) -> None:
    visiting: set[str] = set()
    complete: set[str] = set()

    def visit(slug: str) -> None:
        if slug not in graph or slug in visiting:
            raise ValueError(f"Pré-requisito inexistente ou ciclo no tópico {slug}.")
        if slug in complete:
            return
        visiting.add(slug)
        for prerequisite in graph[slug]:
            visit(prerequisite)
        visiting.remove(slug)
        complete.add(slug)

    for slug, dependencies in graph.items():
        if len(dependencies) != len(set(dependencies)):
            raise ValueError(f"Pré-requisito duplicado no tópico {slug}.")
        visit(slug)


class Curriculum(BaseModel):
    model_config = ConfigDict(extra="forbid")

    language_code: LanguageCode
    version: Annotated[str, StringConstraints(pattern=r"^\d+\.\d+\.\d+$", max_length=25)]
    source: Source
    topics: list[CuratedTopic] = Field(min_length=1, max_length=100)

    @model_validator(mode="after")
    def validate_catalog(self) -> "Curriculum":
        graph = {topic.slug: topic.prerequisites for topic in self.topics}
        if len(graph) != len(self.topics):
            raise ValueError("Tópico duplicado.")
        validate_graph(graph)
        source_url = urlsplit(self.source.url)
        for url in [
            self.source.url,
            self.source.license_url,
            *(t.section_url for t in self.topics),
        ]:
            parsed = urlsplit(url)
            if parsed.scheme != "https" or not parsed.hostname or parsed.username:
                raise ValueError("As referências exigem uma URL HTTPS sem credenciais.")
        if any(urlsplit(t.section_url).hostname != source_url.hostname for t in self.topics):
            raise ValueError("Seções devem pertencer ao domínio da fonte catalogada.")
        return self


def load_curriculum(raw: bytes) -> Curriculum:
    return Curriculum.model_validate_json(normalize("NFC", raw.decode("utf-8-sig")))


def import_curriculum(catalog: Curriculum) -> None:
    language = {"language": catalog.language_code}
    with get_engine().begin() as db:
        db.execute(text("SELECT pg_advisory_xact_lock(hashtext('linguahub.curriculum'))"))
        db.execute(
            text("""
            INSERT INTO app.linguistic_sources (code, metadata)
            VALUES (:code, CAST(:metadata AS jsonb))
            ON CONFLICT (code) DO UPDATE SET metadata = EXCLUDED.metadata
        """),
            {"code": catalog.source.code, "metadata": catalog.source.model_dump_json()},
        )
        for topic in catalog.topics:
            db.execute(
                text("""
                INSERT INTO app.topics (language_code, slug, title)
                VALUES (:language, :slug, :title)
                ON CONFLICT (language_code, slug) DO UPDATE SET title = EXCLUDED.title
            """),
                {**language, "slug": topic.slug, "title": topic.title},
            )
        ids: dict[str, UUID] = {
            slug: topic_id
            for slug, topic_id in db.execute(
                text("SELECT slug, id FROM app.topics WHERE language_code = :language"), language
            )
        }
        graph: dict[str, list[str]] = {slug: [] for slug in ids}
        for child, parent in db.execute(
            text("""
            SELECT t.slug, p.slug FROM app.topic_prerequisites e
            JOIN app.topics t ON t.id = e.topic_id AND t.language_code = e.language_code
            JOIN app.topics p ON p.id = e.prerequisite_id AND p.language_code = e.language_code
            WHERE e.language_code = :language
        """),
            language,
        ):
            graph[child].append(parent)
        for topic in catalog.topics:
            graph[topic.slug] = sorted(set(graph[topic.slug]) | set(topic.prerequisites))
        validate_graph(graph)
        for topic in catalog.topics:
            params = {
                **topic.model_dump(exclude={"prerequisites", "title", "slug"}),
                **language,
                "id": ids[topic.slug],
                "source": catalog.source.code,
                "version": catalog.version,
            }
            db.execute(
                text("""
                INSERT INTO app.topic_details
                    (language_code, topic_id, source_code, competency_code, pilot_band,
                     editorial_status, version, section, section_url, category, objective,
                     examples, rule)
                VALUES (:language, :id, :source, :competency_code, :pilot_band, :editorial_status,
                        :version, :section, :section_url, :category, :objective, :examples, :rule)
                ON CONFLICT (language_code, topic_id) DO UPDATE SET
                    source_code = EXCLUDED.source_code, competency_code = EXCLUDED.competency_code,
                    pilot_band = EXCLUDED.pilot_band, editorial_status = EXCLUDED.editorial_status,
                    version = EXCLUDED.version, section = EXCLUDED.section,
                    section_url = EXCLUDED.section_url, category = EXCLUDED.category,
                    objective = EXCLUDED.objective, examples = EXCLUDED.examples,
                    rule = EXCLUDED.rule
            """),
                params,
            )
            for prerequisite in topic.prerequisites:
                db.execute(
                    text("""
                    INSERT INTO app.topic_prerequisites (language_code, topic_id, prerequisite_id)
                    VALUES (:language, :id, :prerequisite) ON CONFLICT DO NOTHING
                """),
                    {**language, "id": ids[topic.slug], "prerequisite": ids[prerequisite]},
                )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", nargs="?", type=Path)
    parser.add_argument("--validate-only", action="store_true")
    args = parser.parse_args()
    catalog = load_curriculum(args.path.read_bytes() if args.path else sys.stdin.buffer.read())
    if not args.validate_only:
        import_curriculum(catalog)
    print(f"{catalog.language_code} {catalog.version} · {len(catalog.topics)} tópicos")


if __name__ == "__main__":
    main()
