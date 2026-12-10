document.addEventListener("DOMContentLoaded", function() {
    const offlineBanner = document.getElementById("offlineBanner");
    const onlineToastEl = document.getElementById("onlineToast");
    
    // Inisialisasi Toast Bootstrap 5
    const onlineToast = new bootstrap.Toast(onlineToastEl);

    function goOffline() {
        // View Notification Offline //
        offlineBanner.classList.remove("d-none");
    } 

    function goOnline() {
        // Hidden Notification Online
        offlineBanner.classList.add("d-none");
        // Display a success toast that floats for 5 seconds
        onlineToast.show();
    }

    // Checking status when the page loads
    if (!navigator.onLine) {
        goOffline();
    }

    // Real-time network status monitoring
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
});
