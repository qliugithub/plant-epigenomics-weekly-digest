import sys,json,copy
from pathlib import Path
sys.path.insert(0,str(Path.cwd()/'scripts'))
from journal_club import validate,TRAITS
from refresh_resources import LANES
cards=json.loads(Path('data/journal_club.json').read_text())
assert not cards and 'improvement' in LANES
cards={'test':{"origin":"literature","traits":["fruit_quality"],"kind":"hypothesis","conservation":"unverified","zh":{"goal":"FixtureCard goal","strategy_results":"FixtureCard strategy_results","pepper_basis":"FixtureCard pepper_basis","engineering_outcome":"FixtureCard engineering_outcome","tradeoffs_metrics":"FixtureCard tradeoffs_metrics","next_step":"FixtureCard next_step"},"en":{"goal":"FixtureCard goal","strategy_results":"FixtureCard strategy_results","pepper_basis":"FixtureCard pepper_basis","engineering_outcome":"FixtureCard engineering_outcome","tradeoffs_metrics":"FixtureCard tradeoffs_metrics","next_step":"FixtureCard next_step"}}}
for card in cards.values():
 validate(card)
 for mutation in [{'origin':'own_multiomics'},{'conservation':'confirmed'},{'traits':['standard_flowering']},{'en':{}}]:
  try:validate({**card,**mutation});raise AssertionError('Invalid proposal accepted')
  except ValueError:pass
validate(None)
print('PASS: bilingual proposal schema, trait vocabulary, unverified conservation and source scope.')
