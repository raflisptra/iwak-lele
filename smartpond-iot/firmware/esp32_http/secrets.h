#pragma once
#define WIFI_SSID "Clarias"
#define WIFI_PASSWORD "---"
#define SERVER_IP "192.168.30.2"
#define SERVER_PORT 3000
#define MQTT_PORT 1883
#define MQTT_USER "pbllele"
#define MQTT_PASSWORD "---"
#define DEVICE_TOKEN "---"
#define AES_KEY_HEX "---"

#define SIMULATE_SENSORS 0
#define DEFAULT_USE_AES true
#define SEND_INTERVAL_MS 5000UL

#define PH_VOLT_AT_PH7 2.40f  // voltage at pH=7 (ORIGINAL assumption)
#define PH_SLOPE 1.00f        // pH units per volt (ORIGINAL assumption)
#define WATER_RAW_MIN 0       // ADC when dry (ORIGINAL assumption)
#define WATER_RAW_MAX 2500    // ADC at maximum reference (ORIGINAL assumption)
#define INVALIDATE_SATURATED_WATER 1  // raw >=4090 => null (safety diagnostic)












