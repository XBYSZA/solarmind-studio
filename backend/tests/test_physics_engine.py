import unittest

from app.models.schemas import SimulationParams
from app.services.physics_engine import TOTAL_PANELS, simulate


class TestPhysicsEngine(unittest.TestCase):
    def test_panel_count_is_48(self):
        snap = simulate(SimulationParams())
        self.assertEqual(len(snap.panels), TOTAL_PANELS)
        self.assertEqual(TOTAL_PANELS, 48)

    def test_health_score_in_range(self):
        snap = simulate(SimulationParams())
        for p in snap.panels:
            self.assertGreaterEqual(p.pv_health_score, 0.0)
            self.assertLessEqual(p.pv_health_score, 100.0)

    def test_zone_distribution(self):
        snap = simulate(SimulationParams())
        zones = [p.zone for p in snap.panels]
        for z in ["A", "B", "C", "D"]:
            self.assertEqual(zones.count(z), 12)

    def test_dust_increases_loss(self):
        baseline = simulate(SimulationParams(dust_intensity=10.0))
        dusty = simulate(SimulationParams(dust_intensity=80.0))
        self.assertLess(
            dusty.kpi.current_power_kw, baseline.kpi.current_power_kw
        )
        self.assertGreater(
            dusty.kpi.daily_loss_cny, baseline.kpi.daily_loss_cny
        )

    def test_cloud_cover_decreases_power(self):
        clear = simulate(SimulationParams(cloud_cover=5.0))
        cloudy = simulate(SimulationParams(cloud_cover=80.0))
        self.assertLess(cloudy.kpi.current_power_kw, clear.kpi.current_power_kw)

    def test_forecast_has_24_points(self):
        snap = simulate(SimulationParams())
        self.assertEqual(len(snap.forecast_24h), 24)
        self.assertEqual(snap.forecast_24h[0].hour, "00:00")
        self.assertEqual(snap.forecast_24h[23].hour, "23:00")

    def test_ci_bounds_sane(self):
        snap = simulate(SimulationParams())
        for pt in snap.forecast_24h:
            self.assertLessEqual(pt.lower_ci_kw, pt.actual_kw + 1e-6)
            self.assertGreaterEqual(pt.upper_ci_kw, pt.actual_kw - 1e-6)


if __name__ == "__main__":
    unittest.main()
