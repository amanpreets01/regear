from django.core.management.base import BaseCommand
from django.db import transaction
from reservations.models import Store, Users, Unit, Listing

class Command(BaseCommand):
    help = 'Seeds the database with sample Stores, Users, Units, and Listings'

    def handle(self, *args, **kwargs):
        self.stdout.write('Seeding database with sample data...')
        
        try:
            with transaction.atomic():
                # 1. Create Stores
                store_seattle, _ = Store.objects.get_or_create(
                    name='ReGear Seattle Central',
                    defaults={
                        'latitude': 47.6130,
                        'longitude': -122.3273
                    }
                )
                store_austin, _ = Store.objects.get_or_create(
                    name='ReGear Austin South',
                    defaults={
                        'latitude': 30.2452,
                        'longitude': -97.7797
                    }
                )
                store_nyc, _ = Store.objects.get_or_create(
                    name='ReGear Manhattan Midtown',
                    defaults={
                        'latitude': 40.7580,
                        'longitude': -73.9787
                    }
                )
                self.stdout.write('  Created stores.')

                # 2. Create Users
                buyer, _ = Users.objects.get_or_create(
                    email='buyer1@regear.com',
                    defaults={
                        'name': 'Amanpreet Singh',
                        'role': 'buyer'
                    }
                )
                agent, _ = Users.objects.get_or_create(
                    email='agent1@regear.com',
                    defaults={
                        'name': 'Sarah Connor',
                        'role': 'agent'
                    }
                )
                inspector, _ = Users.objects.get_or_create(
                    email='inspector1@regear.com',
                    defaults={
                        'name': 'Marcus Wright',
                        'role': 'inspector'
                    }
                )
                self.stdout.write(f'  Created users. Buyer UUID: {buyer.id}')

                # 3. Create Units and Listings
                items = [
                    {
                        'title': 'Sony A7 III Mirrorless Camera',
                        'category': 'cameras',
                        'serial_number': 'SN-CAM-1001',
                        'price_cents': 149900,
                        'condition': 'excellent',
                        'store': store_seattle,
                        'status': 'listed',
                        'list_status': 'active'
                    },
                    {
                        'title': 'Fender Player Stratocaster Guitar',
                        'category': 'instruments',
                        'serial_number': 'SN-INST-2002',
                        'price_cents': 85000,
                        'condition': 'good',
                        'store': store_austin,
                        'status': 'listed',
                        'list_status': 'active'
                    },
                    {
                        'title': 'Dewalt 20V MAX Cordless Drill Kit',
                        'category': 'tools',
                        'serial_number': 'SN-TOOL-3003',
                        'price_cents': 12000,
                        'condition': 'fair',
                        'store': store_nyc,
                        'status': 'listed',
                        'list_status': 'active'
                    },
                    {
                        'title': 'Canon EOS R5 Mirrorless Camera',
                        'category': 'cameras',
                        'serial_number': 'SN-CAM-1004',
                        'price_cents': 299900,
                        'condition': 'excellent',
                        'store': store_seattle,
                        'status': 'listed',
                        'list_status': 'active'
                    },
                    {
                        'title': 'Yamaha P-125 Digital Piano',
                        'category': 'instruments',
                        'serial_number': 'SN-INST-2005',
                        'price_cents': 49900,
                        'condition': 'good',
                        'store': store_austin,
                        'status': 'listed',
                        'list_status': 'active'
                    },
                    {
                        'title': 'Makita 7-1/4-Inch Corded Circular Saw',
                        'category': 'tools',
                        'serial_number': 'SN-TOOL-3006',
                        'price_cents': 8900,
                        'condition': 'poor',
                        'store': store_nyc,
                        'status': 'listed',
                        'list_status': 'active'
                    },
                    {
                        'title': 'Vintage Leica M6 Rangefinder Camera',
                        'category': 'cameras',
                        'serial_number': 'SN-CAM-1007',
                        'price_cents': 350000,
                        'condition': 'excellent',
                        'store': store_seattle,
                        'status': 'listed',
                        'list_status': 'active'
                    },
                    {
                        'title': 'Gibson Les Paul Standard Guitar',
                        'category': 'instruments',
                        'serial_number': 'SN-INST-2008',
                        'price_cents': 240000,
                        'condition': 'excellent',
                        'store': store_austin,
                        'status': 'sold',
                        'list_status': 'sold'
                    }
                ]

                for item in items:
                    # Create unit
                    unit, unit_created = Unit.objects.get_or_create(
                        serial_number=item['serial_number'],
                        defaults={
                            'store': item['store'],
                            'category': item['category'],
                            'status': item['status'],
                            'condition_grade': item['condition']
                        }
                    )
                    
                    if not unit_created:
                        unit.status = item['status']
                        unit.condition_grade = item['condition']
                        unit.save()

                    # Create listing
                    Listing.objects.get_or_create(
                        unit=unit,
                        defaults={
                            'price_cents': item['price_cents'],
                            'title': item['title'],
                            'description': f"High-quality second hand {item['title']} in {item['condition']} condition, inspected locally at {item['store'].name}.",
                            'status': item['list_status']
                        }
                    )
                
                self.stdout.write(self.style.SUCCESS('Successfully seeded database!'))
                
        except Exception as e:
            self.stdout.write(self.style.ERROR(f'Error seeding database: {e}'))
