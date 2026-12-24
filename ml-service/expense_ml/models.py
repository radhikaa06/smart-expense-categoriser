"""The three models we compare. Each one is TF-IDF followed by a classifier."""

from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

from expense_ml.text import clean

SEED = 42

# Two ways to cut text into pieces. Cross-validation decides which is better.
#   word:    whole words and pairs of words ("fried", "rice", "fried rice")
#   char_wb: groups of 2 to 4 letters inside words, which helps with spelling
#            differences such as "vadapav" and "vada pav"
TEXT_OPTIONS = [
    {"tfidf__analyzer": ["word"], "tfidf__ngram_range": [(1, 1), (1, 2)]},
    {"tfidf__analyzer": ["char_wb"], "tfidf__ngram_range": [(2, 4), (3, 5)]},
]

# The one setting we try for each classifier.
CLASSIFIER_OPTIONS = {
    "Naive Bayes": {"classifier__alpha": [0.05, 0.1, 0.3, 1.0]},
    "Logistic Regression": {"classifier__alpha": [1.0, 0.3, 0.1, 0.03]},
    "Linear SVM": {"classifier__C": [0.1, 0.3, 1, 3]},
}


def build(name: str) -> Pipeline:
    """Makes a new, untrained model."""
    classifiers = {
        "Naive Bayes": MultinomialNB(),
        # "balanced" gives small categories more weight during training.
        "Logistic Regression": LogisticRegression(max_iter=2000, class_weight="balanced"),
        "Linear SVM": LinearSVC(class_weight="balanced", random_state=SEED),
    }
    return Pipeline(
        [
            ("tfidf", TfidfVectorizer(preprocessor=clean, sublinear_tf=True)),
            ("classifier", classifiers[name]),
        ]
    )


def options(name: str) -> list[dict]:
    """All settings to try for one model."""
    return [{**text, **CLASSIFIER_OPTIONS[name]} for text in TEXT_OPTIONS]


def calibrate(model: Pipeline) -> CalibratedClassifierCV:
    """Turns SVM scores into probabilities.

    A Linear SVM only gives a distance ("how far from the border"), not a
    chance. Calibration learns how distance relates to being right. It trains
    on some folds and learns that relation on the fold that was left out.
    """
    return CalibratedClassifierCV(model, method="sigmoid", cv=3)
