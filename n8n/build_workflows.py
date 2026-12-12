#!/usr/bin/env python3
"""Assemble importable n8n workflow JSON from the readable Code-node sources."""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
OUT = ROOT / "workflows"


def read(name: str) -> str:
    return (SRC / name).read_text()


def with_hmac(name: str) -> str:
    return "const crypto = require('crypto');\n" + read("hmac.js") + "\n" + read(name)


def node(name: str, type_: str, version: float | int, position: list[int], parameters: dict, **extra) -> dict:
    body = {
        "parameters": parameters,
        "id": extra.pop("id"),
        "name": name,
        "type": type_,
        "typeVersion": version,
        "position": position,
    }
    body.update(extra)
    return body


def code_node(name: str, node_id: str, position: list[int], source: str, hmac: bool) -> dict:
    return node(
        name,
        "n8n-nodes-base.code",
        2,
        position,
        {"jsCode": with_hmac(source) if hmac else read(source)},
        id=node_id,
    )


def http_node(name: str, node_id: str, position: list[int]) -> dict:
    return node(
        name,
        "n8n-nodes-base.httpRequest",
        4.2,
        position,
        {
            "method": "POST",
            "url": "={{ $json.url }}",
            "sendHeaders": True,
            "headerParameters": {
                "parameters": [
                    {"name": "Content-Type", "value": "application/json"},
                    {"name": "X-LendLoop-Timestamp", "value": "={{ $json.timestamp }}"},
                    {"name": "X-LendLoop-Signature", "value": "={{ $json.signature }}"},
                ]
            },
            "sendBody": True,
            "contentType": "raw",
            "rawContentType": "application/json",
            "body": "={{ $json.rawBody }}",
            "options": {
                "timeout": 15000,
                "response": {"response": {"fullResponse": True, "neverError": False}},
            },
        },
        id=node_id,
        retryOnFail=True,
        maxTries=4,
        waitBetweenTries=3000,
    )


def sticky(name: str, node_id: str, position: list[int], content: str, width: int, height: int) -> dict:
    return node(
        name,
        "n8n-nodes-base.stickyNote",
        1,
        position,
        {"content": content, "width": width, "height": height},
        id=node_id,
    )


def workflow(name: str, nodes: list[dict], connections: dict) -> dict:
    return {
        "name": name,
        "nodes": nodes,
        "connections": connections,
        "pinData": {},
        "settings": {"executionOrder": "v1"},
        "staticData": None,
        "meta": {"templateCredsSetupCompleted": True},
    }


def link(connections: dict, source: str, target: str, output: int = 0) -> None:
    connections.setdefault(source, {"main": []})
    outputs = connections[source]["main"]
    while len(outputs) <= output:
        outputs.append([])
    outputs[output].append({"node": target, "type": "main", "index": 0})


def respond(name: str, node_id: str, position: list[int], code: int, body: str) -> dict:
    return node(
        name,
        "n8n-nodes-base.respondToWebhook",
        1.1,
        position,
        {
            "respondWith": "json",
            "responseBody": body,
            "options": {"responseCode": code},
        },
        id=node_id,
    )


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)

    loan_nodes = [
        sticky(
            "Setup",
            "a1b2c3d4-0001-4000-8000-000000000001",
            [-80, 40],
            "\n".join(
                [
                    "## LendLoop loan requested",
                    "1. Import, then open Settings and set Error workflow to **LendLoop — Error handler**.",
                    "2. Activate the workflow and copy the production webhook URL.",
                    "3. `npx convex env set N8N_LOAN_REQUESTED_WEBHOOK_URL <that url>`.",
                    "Convex cloud cannot reach http://localhost. Use a tunnel or a hosted n8n.",
                    "The log step is the notification. It does not send email.",
                    "Do not paste the HMAC secret into this workflow.",
                ]
            ),
            420,
            280,
        ),
        node(
            "Loan requested",
            "n8n-nodes-base.webhook",
            2,
            [380, 260],
            {
                "httpMethod": "POST",
                "path": "lendloop-loan-requested",
                "responseMode": "responseNode",
                "options": {"rawBody": True},
            },
            id="a1b2c3d4-0001-4000-8000-000000000002",
            webhookId="c0ffee00-0001-4000-8000-000000000002",
        ),
        code_node(
            "Verify signature",
            "a1b2c3d4-0001-4000-8000-000000000003",
            [640, 260],
            "verify-incoming.js",
            True,
        ),
        node(
            "Signature valid?",
            "n8n-nodes-base.if",
            2.2,
            [900, 260],
            {
                "conditions": {
                    "options": {"caseSensitive": True, "leftValue": "", "typeValidation": "strict"},
                    "conditions": [
                        {
                            "id": "valid-flag",
                            "leftValue": "={{ $json.valid }}",
                            "rightValue": True,
                            "operator": {"type": "boolean", "operation": "true"},
                        }
                    ],
                    "combinator": "and",
                }
            },
            id="a1b2c3d4-0001-4000-8000-000000000004",
        ),
        code_node(
            "Log notification",
            "a1b2c3d4-0001-4000-8000-000000000005",
            [1160, 140],
            "log-loan-requested.js",
            False,
        ),
        respond(
            "Accept",
            "a1b2c3d4-0001-4000-8000-000000000006",
            [1400, 140],
            200,
            "={{ JSON.stringify({ ok: true }) }}",
        ),
        respond(
            "Reject",
            "a1b2c3d4-0001-4000-8000-000000000007",
            [1160, 400],
            401,
            "={{ JSON.stringify({ ok: false, error: $json.reason }) }}",
        ),
    ]
    loan_connections: dict = {}
    link(loan_connections, "Loan requested", "Verify signature")
    link(loan_connections, "Verify signature", "Signature valid?")
    link(loan_connections, "Signature valid?", "Log notification", 0)
    link(loan_connections, "Signature valid?", "Reject", 1)
    link(loan_connections, "Log notification", "Accept")

    overdue_nodes = [
        sticky(
            "Setup",
            "b1b2c3d4-0002-4000-8000-000000000001",
            [-80, 20],
            "\n".join(
                [
                    "## Daily overdue",
                    "Runs at 08:00 UTC. Signs both calls to Convex, verifies both responses,",
                    "logs a reminder, then asks Convex to mark the loan overdue.",
                    "HTTP nodes retry up to 4 times, waiting 3 seconds between attempts.",
                    "Set this workflow's Error workflow to **LendLoop — Error handler**.",
                    "Re-runs are safe: Convex ignores a reminder key it already stored.",
                ]
            ),
            420,
            260,
        ),
        node(
            "Daily 08:00 UTC",
            "n8n-nodes-base.scheduleTrigger",
            1.2,
            [380, 240],
            {
                "rule": {
                    "interval": [
                        {"field": "days", "daysInterval": 1, "triggerAtHour": 8, "triggerAtMinute": 0}
                    ]
                }
            },
            id="b1b2c3d4-0002-4000-8000-000000000002",
        ),
        code_node("Sign list request", "b1b2c3d4-0002-4000-8000-000000000003", [620, 240], "build-list-request.js", True),
        http_node("POST overdue list", "b1b2c3d4-0002-4000-8000-000000000004", [860, 240]),
        code_node("Verify list response", "b1b2c3d4-0002-4000-8000-000000000005", [1100, 240], "verify-list-response.js", True),
        code_node("Log reminders", "b1b2c3d4-0002-4000-8000-000000000006", [1340, 240], "log-reminders.js", False),
        code_node("Sign ack", "b1b2c3d4-0002-4000-8000-000000000007", [1580, 240], "build-ack.js", True),
        http_node("POST overdue ack", "b1b2c3d4-0002-4000-8000-000000000008", [1820, 240]),
        code_node("Verify ack response", "b1b2c3d4-0002-4000-8000-000000000009", [2060, 240], "verify-ack-response.js", True),
    ]
    overdue_connections: dict = {}
    names = [item["name"] for item in overdue_nodes if item["type"] != "n8n-nodes-base.stickyNote"]
    for source, target in zip(names, names[1:]):
        link(overdue_connections, source, target)

    error_nodes = [
        sticky(
            "Note",
            "c1b2c3d4-0003-4000-8000-000000000001",
            [80, 40],
            "\n".join(
                [
                    "## Error handler",
                    "Assign this workflow as the Error workflow on the other two.",
                    "It logs the workflow name, execution id, last node, and error message.",
                    "It does not log headers or bodies, so signatures and names stay out of this trail.",
                ]
            ),
            420,
            200,
        ),
        node(
            "On error",
            "n8n-nodes-base.errorTrigger",
            1,
            [200, 280],
            {},
            id="c1b2c3d4-0003-4000-8000-000000000002",
        ),
        code_node("Log failure", "c1b2c3d4-0003-4000-8000-000000000003", [460, 280], "log-error.js", False),
    ]
    error_connections: dict = {}
    link(error_connections, "On error", "Log failure")

    files = {
        "loan-requested.json": workflow("LendLoop — Loan requested", loan_nodes, loan_connections),
        "overdue-daily.json": workflow("LendLoop — Daily overdue", overdue_nodes, overdue_connections),
        "error-handler.json": workflow("LendLoop — Error handler", error_nodes, error_connections),
    }
    for filename, body in files.items():
        (OUT / filename).write_text(json.dumps(body, indent=2) + "\n")
        print(filename)


if __name__ == "__main__":
    main()
