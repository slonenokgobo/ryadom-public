"""Keep a reproducible sample of recordings out of optimization."""
import random
import unicodedata


def split(count, size):
    if not 0 < size < count:
        raise ValueError('Invalid evaluation size')
    indices = list(range(count))
    random.Random(42).shuffle(indices)
    return indices[size:], indices[:size]


def normalize(text):
    return ''.join(c for c in unicodedata.normalize('NFKC', text).casefold()
                   if not c.isspace() and not unicodedata.category(c).startswith('P'))


def matches(expected, actual):
    reference = normalize(expected)
    return bool(reference) and reference == normalize(actual)


def words(text):
    text = unicodedata.normalize('NFKC', text).casefold()
    return ''.join(' ' if unicodedata.category(c).startswith('P') else c for c in text).split()


def edits(reference, hypothesis):
    row = list(range(len(hypothesis) + 1))
    for i, a in enumerate(reference, 1):
        next_row = [i]
        for j, b in enumerate(hypothesis, 1):
            next_row.append(min(row[j]+1, next_row[-1]+1, row[j-1]+(a != b)))
        row = next_row
    return row[-1]


def metrics(pairs, lang):
    exact = errors = total = warnings = 0
    negatives = {'ru': {'не','нет','нельзя','никогда','ни'}, 'en': {'not','no','never','cannot'}}.get(lang, set())
    for expected, actual in pairs:
        ref, hyp = words(expected), words(actual)
        exact += matches(expected, actual)
        errors += edits(ref, hyp)
        total += len(ref)
        if negatives:
            warnings += [w for w in ref if w in negatives] != [w for w in hyp if w in negatives]
    return dict(matches=exact, wordScore=max(0, round(100*(total-errors)/total)) if total else 0,
                warnings=warnings)
