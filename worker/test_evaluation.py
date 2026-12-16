import unittest
from evaluation import split, matches


class EvaluationTests(unittest.TestCase):
    def test_partition(self):
        for count, size in [(100, 20), (101, 21), (150, 30)]:
            training, verification = split(count, size)
            self.assertEqual(len(training), count-size)
            self.assertEqual(len(verification), size)
            self.assertEqual(sorted(training+verification), list(range(count)))
            self.assertEqual(split(count, size), (training, verification))

    def test_transcripts(self):
        self.assertTrue(matches('Olá, mundo!', 'olá mundo'))
        self.assertFalse(matches('hello', 'help'))
        self.assertFalse(matches('...', ''))

    def test_partial_words_and_negation(self):
        from evaluation import metrics
        result = metrics([('I cannot drink water', 'I drink water'), ('Yes!', 'yes')], 'en')
        self.assertEqual(result, dict(matches=1, wordScore=80, warnings=1))
        self.assertEqual(metrics([('no', 'yes yes yes')], 'en')['wordScore'], 0)
