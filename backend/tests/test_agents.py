import json
import unittest

from fastapi.testclient import TestClient

from app.db.database import init_db
from app.main import app


class TestAgentsWorkflow(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        init_db()
        cls.client = TestClient(app)

    def test_agents_run_sse_and_history(self):
        with self.client.stream(
            "POST",
            "/api/agents/run",
            json={"params": {}, "extra_note": "Stage 3A 冒烟"},
        ) as resp:
            self.assertEqual(resp.status_code, 200)
            seen_events: list[str] = []
            seen_agents: set[str] = set()
            complete_payload: dict | None = None
            for line in resp.iter_lines():
                if not line:
                    continue
                if line.startswith("event:"):
                    seen_events.append(line[6:].strip())
                elif line.startswith("data:"):
                    data = json.loads(line[5:].strip())
                    seen_agents.add(data.get("agent_id", ""))
                    if data.get("event") == "workflow_complete":
                        complete_payload = data.get("payload", {})

            # 4 agent 生命周期齐备
            for agent in ("diagnosis", "forecast", "dispatch", "report"):
                self.assertIn(agent, seen_agents)
            self.assertIn("agent_start", seen_events)
            self.assertIn("tool_call", seen_events)
            self.assertIn("agent_thinking", seen_events)
            self.assertIn("agent_output", seen_events)
            self.assertIn("workflow_complete", seen_events)

            # workflow_complete 含 run_id + report_markdown
            self.assertIsNotNone(complete_payload)
            self.assertTrue(complete_payload["run_id"].startswith("run_"))
            self.assertIn("运维决策工单", complete_payload["report_markdown"])

            run_id = complete_payload["run_id"]

        # 历史列表能查到
        hist = self.client.get("/api/history").json()
        self.assertGreaterEqual(len(hist["items"]), 1)
        self.assertIn(run_id, [it["id"] for it in hist["items"]])

        # 单条详情能取到
        one = self.client.get(f"/api/history/{run_id}")
        self.assertEqual(one.status_code, 200)
        body = one.json()
        self.assertIn("report_markdown", body)
        self.assertIn("紧急热斑检修表", body["report_markdown"])


if __name__ == "__main__":
    unittest.main()
