from django.urls import path
from .views import ListingListAPIView, ReserveListingAPIView

urlpatterns = [
    path('listings/', ListingListAPIView.as_view(), name='listing-list'),
    path('listings/<uuid:listing_id>/reserve', ReserveListingAPIView.as_view(), name='reserve-listing'),
]
