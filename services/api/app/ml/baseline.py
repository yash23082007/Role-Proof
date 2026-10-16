"""No classifier ships by default. Train only after an approved labelled dataset exists."""


def train_baseline(*_args, **_kwargs):
    raise RuntimeError("ML is disabled: curate consented, reviewed labels and pass the evaluation release gate first.")
