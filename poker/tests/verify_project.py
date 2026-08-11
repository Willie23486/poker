import json
import re
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

html = (ROOT / "index.html").read_text()
javascript = (ROOT / "app.js").read_text()

HTMLParser().feed(html)
ids = set(re.findall(r'id="([^"]+)', html))
references = set(re.findall(r"\$\('#([A-Za-z][\w-]*)'\)", javascript))
missing = sorted(references - ids)
assert not missing, f"JavaScript references missing HTML IDs: {missing}"

required = {
    "heroStack", "villainStack", "customRangeMatrix",
    "comparisonTable", "trainingSpot", "historyText", "benchmarkResults",
    "rangeSituation", "rangeStats", "rangeHandDetail",
    "rangeCompareToggle", "rangeZoomIn", "trainingBreakdown",
    "reviewMistakes", "trainingAverageScore", "trainingGamesList",
    "clearTrainingGames", "resetTraining", "trainingAchievements",
    "lastTrainingReview", "lastTrainingReviewPanel", "closeLastTrainingReview"
}
assert required <= ids, f"Missing feature surfaces: {sorted(required - ids)}"

training_markup = html[html.index('id="trainingView"'):html.index('</main>')]
assert '<select' not in training_markup, "Training Mode should not contain dropdowns"
assert 'id="trainingTimerTrack"' not in training_markup, "Training Mode should not contain a timer"
assert "startTrainingTimer" not in javascript, "Training timer logic should be removed"
assert "shuffled(['Preflop','Flop','Turn','River'])" in javascript, "Training street deck must balance all four streets"
assert "generateHardRandomSpot" in javascript, "Hard random training generator is required"
assert "const players = 2 + Math.floor(Math.random() * 5)" in javascript, "Training player count must randomize from two through six"
assert "activePositions" in javascript, "Random multiway training seats must be tracked"
assert "score >= 80 ? -10 : score >= 60 ? -25 : -50" in javascript, "Training must grade close, moderate, and major mistakes differently"
assert "Math.min(50,progress.streak * 10)" in javascript, "Training must award escalating streak bonuses"
assert "trainingAnswerChoices" in javascript and "aggressiveAmount" in javascript, "Training must require exact aggressive sizing"
assert "<strong>Range hidden</strong>" in javascript, "Opponent style must remain hidden before an answer"
assert "weakestTrainingStreet" in javascript, "Training difficulty must adapt to weak streets"
assert "missedConceptForStreet" in javascript, "Training must revisit missed concepts"
assert "trainingActionContext" in javascript, "Training hands must include prior action context"
assert "trainingAchievementStates" in javascript, "Training achievements must be available"
assert "lastTrainingReviewPanel').classList.remove('hidden')" in javascript, "Answer review must open automatically"
assert "willieslabs-training-games" in javascript, "Past training games must be stored"
assert "archiveTrainingGame('Completed')" in javascript, "Completed games must be archived"
assert "archiveTrainingGame('Restarted')" in javascript, "Restarted games must be archived"

spots = json.loads((ROOT / "reference-spots.json").read_text())
assert len(spots) >= 4, "At least four transparent reference spots are required"
for spot in spots:
    assert spot["name"] and len(spot["equity"]) == 2 and spot["actions"]
    assert len(spot["state"]["hand"]) == 2

print(f"Project wiring passed with {len(spots)} reference spots")
