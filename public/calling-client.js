// calling-client.js - WebRTC Video Calling Client

class CallingClient {
  constructor(serverUrl) {
    this.socket = io(serverUrl);
    this.localStream = null;
    this.peerConnection = null;
    this.currentCall = null;
    
    this.setupSocketListeners();
  }
  
  setupSocketListeners() {
    // Incoming call
    this.socket.on('incoming-call', (data) => {
      this.onIncomingCall(data);
    });
    
    // Call answered
    this.socket.on('call-answered', async (data) => {
      await this.handleAnswer(data);
    });
    
    // ICE candidates
    this.socket.on('ice-candidate', (data) => {
      this.addIceCandidate(data.candidate);
    });
    
    // Call ended
    this.socket.on('call-ended', () => {
      this.endCall();
    });
  }
  
  async startCall(targetCode) {
    this.localStream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true
    });
    
    document.getElementById('local-video').srcObject = this.localStream;
    
    this.peerConnection = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' }
      ]
    });
    
    this.localStream.getTracks().forEach(track => {
      this.peerConnection.addTrack(track, this.localStream);
    });
    
    this.peerConnection.ontrack = (event) => {
      document.getElementById('remote-video').srcObject = event.streams[0];
    };
    
    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate) {
        this.socket.emit('ice-candidate', {
          targetCode,
          candidate: event.candidate
        });
      }
    };
    
    const offer = await this.peerConnection.createOffer();
    await this.peerConnection.setLocalDescription(offer);
    
    this.socket.emit('call-user', { targetCode, offer });
    this.currentCall = targetCode;
  }
  
  async answerCall(offer, callerCode) {
    this.localStream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true
    });
    
    document.getElementById('local-video').srcObject = this.localStream;
    
    this.peerConnection = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' }
      ]
    });
    
    this.localStream.getTracks().forEach(track => {
      this.peerConnection.addTrack(track, this.localStream);
    });
    
    this.peerConnection.ontrack = (event) => {
      document.getElementById('remote-video').srcObject = event.streams[0];
    };
    
    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate) {
        this.socket.emit('ice-candidate', {
          targetCode: callerCode,
          candidate: event.candidate
        });
      }
    };
    
    await this.peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
    
    const answer = await this.peerConnection.createAnswer();
    await this.peerConnection.setLocalDescription(answer);
    
    this.socket.emit('answer-call', { callerCode, answer });
    this.currentCall = callerCode;
  }
  
  async handleAnswer(data) {
    await this.peerConnection.setRemoteDescription(
      new RTCSessionDescription(data.answer)
    );
  }
  
  async addIceCandidate(candidate) {
    if (this.peerConnection) {
      await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
    }
  }
  
  endCall() {
    if (this.localStream) {
      this.localStream.getTracks().forEach(track => track.stop());
    }
    if (this.peerConnection) {
      this.peerConnection.close();
    }
    this.currentCall = null;
  }
  
  onIncomingCall(data) {
    // Show incoming call UI
    document.getElementById('caller-info').textContent = 
      `${data.callerName} (${data.callerCode})`;
    document.getElementById('incoming-call').style.display = 'flex';
    
    // Store for answer
    this.incomingCallData = data;
  }
}

// Export for use
window.CallingClient = CallingClient;