import pytest


@pytest.fixture(autouse=True)
def custom_integrations(enable_custom_integrations):
    yield


@pytest.fixture(scope="session")
def mock_bluetooth_adapters():
    """Not used here, and it breaks when the versions of the test libraries do not match."""
