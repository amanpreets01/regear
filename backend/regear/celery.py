import os
from celery import Celery

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'regear.settings')

app = Celery('regear')

app.config_from_object('django.conf:settings', namespace='CELERY')

app.autodiscover_tasks()
